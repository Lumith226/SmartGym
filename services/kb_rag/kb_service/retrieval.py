from collections import Counter, defaultdict
import math
import os
import re
from pathlib import Path
from .config import Settings
from .ingest import read_json
from .models import QueryRequest, Evidence
from .providers import OllamaEmbedder, ProviderError
from .text import tokens, expand_query, detect_exercises, EXERCISES, normalize, fitness_intent
from .v4 import explain_labels

LABEL_TERMS = {
    'BACK_ROUNDING':'back spine torso lung', 'KNEE_VALGUS':'knees alignment goi',
    'KNEE_ALIGNMENT':'knees alignment goi', 'SHALLOW_DEPTH':'depth lower thighs parallel nong',
    'HIP_ALIGNMENT':'hips sag hike torso hong', 'HIP_TOO_HIGH':'hips hike upwards hong cao',
    'HIP_SAG':'back sag rigid torso vong lung', 'HAND_PLACEMENT':'hands shoulder width tay',
    'NOT_RAISING_HIPS':'raise hips pelvis rib cage nang hong', 'SHALLOW_RANGE':'knees hips range',
    'ARMS_INCOMPLETE':'arms overhead tay', 'LEGS_TOO_NARROW':'legs apart chan',
    'NOT_JUMPING':'jump legs apart',
}

def movement_phase(section, text):
    """Exercise instructions with an explicit movement phase."""
    return bool(re.search(r'\b(?:upward|downward) phase\b', text, re.I)
                or re.search(r'\b(?:execute|drive|return|descent)\b', section or '', re.I))

class Retriever:
    def __init__(self, settings: Settings):
        self.settings=settings
        self.snapshot=read_json(settings.index_dir/'snapshot.json')
        self.chunks=self.snapshot['chunks']
        self.by_id={c['chunk_id']:c for c in self.chunks}
        self.documents={c['chunk_id']:Counter(tokens(c['title']+' '+(c.get('section') or '')+' '+c['text'])) for c in self.chunks}
        self.df=Counter(t for counts in self.documents.values() for t in counts)
        self.avg_length=sum(sum(x.values()) for x in self.documents.values())/max(1,len(self.documents))
        self.embeddings=None
        self.dense_status='not_indexed'
        path=settings.index_dir/'embeddings.json'
        if path.exists():
            v=read_json(path)
            if v.get('kb_version')==self.snapshot['version'] and v.get('model')==settings.embed_model and set(v.get('vectors',{}))==set(self.by_id):
                self.embeddings=v['vectors'];self.dense_status='ready'
            else: self.dense_status='stale_or_different_model'

    def search(self, request: QueryRequest, mode: str | None=None, semantic_scope: bool=False):
        mode=mode or self.settings.retrieval_mode
        if mode not in ['lexical','graph','dense','hybrid']: raise ValueError('Unknown retrieval mode')
        obs=request.observation
        if request.exercise_code and obs and request.exercise_code!=obs.exercise_code:
            raise ValueError('exercise_code conflicts with observation')
        detected=detect_exercises(request.message)
        exercise=request.exercise_code or (obs.exercise_code if obs else None)
        if not exercise and len(detected)==1: exercise=detected[0]
        exercises=[exercise] if exercise else detected
        labels=obs.labels if obs else []
        v4_rows=explain_labels(obs,self.snapshot) if obs and obs.schema_version else []
        v4_criteria={cid for row in v4_rows for cid in row['criterion_ids']}
        if not semantic_scope and not fitness_intent(request.message,labels):
            return [], [], {'mode':mode,'dense_status':self.dense_status,'exercise_code':exercise,'reason':'out_of_scope','channels_used':[]}
        query=expand_query(request.message)+' '+' '.join(LABEL_TERMS.get(label.upper(),'') for label in labels)
        if v4_rows:query+=' '+' '.join(row['name_vi']+' '+row['raw_label'] for row in v4_rows)
        qt=set(tokens(query))
        if exercise: query += ' '+ ' '.join(EXERCISES[exercise][:2])
        # Prevent an exercise-only context from turning an unrelated question into a supported answer.
        topic_tokens=set(tokens(expand_query(request.message)))
        lexical_overlap=any(topic_tokens.intersection(counts) for counts in self.documents.values())
        if not semantic_scope and not lexical_overlap and not v4_rows and not any(label.upper() in LABEL_TERMS for label in labels):
            return [], [], {'mode':mode,'dense_status':self.dense_status,'exercise_code':exercise,'reason':'no_query_vocabulary_overlap','channels_used':[]}
        eligible=[c for c in self.chunks if not exercises or set(exercises).intersection(c['exercise_codes']) or not c['exercise_codes']]
        n=len(self.documents)
        lexical=[]
        for c in eligible:
            counts=self.documents[c['chunk_id']];length=sum(counts.values());score=0
            for t in qt:
                freq=counts.get(t,0)
                if freq:
                    idf=math.log(1+(n-self.df[t]+0.5)/(self.df[t]+0.5))
                    score += idf*freq*2.5/(freq+1.5*(0.25+0.75*length/self.avg_length))
            if score>0: lexical.append((c['chunk_id'],score))
        lexical.sort(key=lambda x:(-x[1],x[0]))
        graph_claims=[];graph_scores=defaultdict(float)
        graph_backend='local_snapshot'
        supports=None
        if mode in ('graph','hybrid') and exercises and os.getenv('KB_GRAPH_BACKEND','local')=='neo4j':
            try:
                from .graph import claim_support
                supports={}
                for code in exercises:supports.update(claim_support(self.snapshot['version'],code))
                graph_backend='neo4j'
            except ProviderError:
                supports=None
                graph_backend='neo4j_unavailable_local_snapshot_fallback'
        # This graph currently models exercise-specific form criteria, not
        # generic anatomical concepts. Broad anatomy questions use text/vector
        # evidence instead of forcing unrelated exercise criteria into context.
        for claim in (self.snapshot['claims'] if exercises else []):
            if obs and obs.schema_version and claim['id'] not in v4_criteria:continue
            if supports is not None:
                if not set(claim['chunk_ids']).issubset(supports.get(claim['id'], ())): continue
            if claim['exercise_code'] not in exercises: continue
            shared=len(qt.intersection(tokens(claim['text_vi']+' '+claim['anchor'])))
            label_shared=set(x.upper() for x in labels).intersection(claim.get('labels',[]))
            if shared or label_shared or claim['id'] in v4_criteria:
                score=shared+4*len(label_shared)+(8 if claim['id'] in v4_criteria else 0)+0.1
                graph_claims.append({**claim,'retrieval_score':score})
                for cid in claim['chunk_ids']: graph_scores[cid]+=score
        graph_claims.sort(key=lambda x:(-x['retrieval_score'],x['id']))
        graph=sorted(graph_scores.items(), key=lambda x:(-x[1],x[0]))
        dense=[];dense_status=self.dense_status
        if mode in ('hybrid','dense') and self.embeddings:
            try:
                vector=OllamaEmbedder(self.settings).embed([query],query=True)[0]
                if any(len(v)!=len(vector) for v in self.embeddings.values()): raise ProviderError('Embedding dimension mismatch')
                dense=[(c['chunk_id'],sum(a*b for a,b in zip(vector,self.embeddings[c['chunk_id']]))) for c in eligible]
                dense=sorted((x for x in dense if x[1]>0),key=lambda x:(-x[1],x[0]))
            except ProviderError: dense_status='unavailable_fallback_to_lexical_and_graph'
        lists={'lexical':lexical} if mode=='lexical' else {'graph':graph} if mode=='graph' else {'dense':dense} if mode=='dense' else {'lexical':lexical,'graph':graph,'dense':dense}
        scores=defaultdict(float);channels=defaultdict(list)
        for channel,ranked in lists.items():
            for rank,(cid,_) in enumerate(ranked[:30],1):
                scores[cid]+=1/(60+rank)
                channels[cid].append(channel)
        ranked_ids=sorted(scores,key=lambda cid:(-scores[cid],cid))
        selected=[]
        if len(exercises)>1:
            # Reserve source evidence for each compared exercise, rather than
            # letting the first named exercise occupy the entire context.
            for code in exercises:
                candidates=[cid for cid in ranked_ids if code in self.by_id[cid]['exercise_codes']]
                if re.search(r'\b(?:chuyen dong chinh|main movement)\b',normalize(request.message)):
                    # A multi-exercise RRF cutoff can omit all movement phases
                    # on one side. Give the phase evidence a slot within that side.
                    phases=[c['chunk_id'] for c in eligible if code in c['exercise_codes']
                            and movement_phase(c.get('section'),c['text'])]
                    phases.sort(key=lambda cid:(-scores[cid],cid))
                    for cid in phases[:2]:
                        if cid not in channels:channels[cid]=['exercise_movement_phase']
                    candidates=list(dict.fromkeys(phases[:2]+candidates))
                selected.extend(cid for cid in candidates[:max(1,request.top_k//len(exercises))] if cid not in selected)
        if len(exercises)==1 and not obs and re.search(r'\b(?:toan than|whole body|full[ -]body)\b', normalize(request.message)):
            purpose_sources={s['id'] for s in self.snapshot['sources']
                             if s.get('source_role')=='publisher_exercise_description'}
            purpose_chunks=[c['chunk_id'] for c in eligible if c['source_id'] in purpose_sources
                            and exercises[0] in c['exercise_codes']
                            and re.search(r'\b(?:whole body|full[ -]body)\b', c['text'], re.I)]
            for cid in purpose_chunks:
                if cid not in channels:channels[cid]=['publisher_description']
            selected.extend(purpose_chunks[:1])
        selected=(selected+[cid for cid in ranked_ids if cid not in selected])[:request.top_k]
        # Speed/angle/rps alone can be ordinary training questions. Reserve
        # software documentation only for an explicit model/label intent.
        technical=bool(re.search(r'\b(?:model|labels?|schema|contract|nhãn)\b',request.message.casefold()))
        if technical and not obs:
            source_roles={s['id']:s.get('source_role') for s in self.snapshot['sources']}
            protocol=next((cid for cid in ranked_ids if source_roles.get(self.by_id[cid]['source_id'])=='technical_system_description_not_exercise_prescription'),None)
            if protocol and protocol not in selected:selected=([protocol]+selected)[:request.top_k]
        # An exercise name can dominate all ranks even when the requested
        # topic is shared training guidance. Reserve independently retrieved
        # general evidence for the actual topic, never an exercise answer.
        general_reserved=[]
        if mode=='hybrid' and not obs:
            topic=normalize(request.message)
            topics=[(r'\b(?:khoi dong|warm[ -]?up)\b',r'\bwarm[ -]?up\b|\bwarming up\b'),
                    (r'\b(?:ha nhiet|tha long|cool[ -]?down)\b',r'\bcool[ -]?down\b|\bcooling down\b'),
                    (r'\b(?:cuong do|intensity|talk test|noi chuyen)\b',r'\bintensity\b|\btalk test\b'),
                    (r'\b(?:phuc hoi|recovery|nghi giua|rest period)\b',r'\brecovery\b|\brest\b'),
                    (r'\b(?:tang dan|bat dau nhe|gradual\w*)\b',
                     r'\b(?:start low and go slow|gradually increas\w*|increase physical activity gradually)\b')]
            patterns=[evidence_pattern for intent_pattern,evidence_pattern in topics if re.search(intent_pattern,topic)]
            general_sources={s['id'] for s in self.snapshot['sources'] if s.get('general_guidance') and
                             s.get('source_role')!='technical_system_description_not_exercise_prescription'}
            if patterns:
                general_matches=[c['chunk_id'] for c in eligible if c['source_id'] in general_sources and
                                 any(re.search(pattern,c['text'].casefold()) for pattern in patterns)]
                general_matches.sort(key=lambda cid:(-scores[cid],cid))
                general_reserved=general_matches[:min(2,request.top_k)]
                for cid in general_reserved:
                    if cid not in channels:channels[cid]=['general_guidance_topic']
                selected=(general_reserved+[cid for cid in selected if cid not in general_reserved])[:request.top_k]
        if obs and obs.schema_version:
            reserved=[]
            for claim in graph_claims:
                ids=claim['chunk_ids']
                combined=list(dict.fromkeys(reserved+ids))
                if ids and all(cid in self.by_id for cid in ids) and len(combined)<=request.top_k:
                    reserved=combined
            for cid in reserved:
                if not channels[cid]: channels[cid]=['criterion_support']
            selected=(reserved+[cid for cid in selected if cid not in reserved])[:request.top_k]
        evidence=[Evidence(**{k:v for k,v in self.by_id[cid].items() if k!='exercise_codes'},score=round(scores[cid],6),channels=channels[cid]) for cid in selected]
        selected_set=set(selected)
        # Only pass claims supported by evidence actually supplied to the generator.
        graph_claims=[c for c in graph_claims if c['chunk_ids'] and selected_set.issuperset(c['chunk_ids'])]
        trace={'mode':mode,'dense_status':dense_status,'exercise_code':exercise,'compared_exercises':exercises if len(exercises)>1 else [],'expanded_query':query,
            'reserved_general_guidance':general_reserved,
            'graph_backend':graph_backend,
            'channels_used':[name for name,lst in lists.items() if lst], 'fusion':'reciprocal_rank_fusion_k60',
            'label_mapping':'verified_v4_contract' if obs and obs.schema_version else 'provisional; confirm exact DL label identifiers before integration'}
        return evidence,graph_claims,trace
