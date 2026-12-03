import type {Metadata} from 'next';
import {Chat} from './chat';
import {AuthUnavailable,requireProfile} from '../auth/session';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Hỏi SmartGym',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function ChatPage({searchParams}:{searchParams:Promise<{resultId?:string|string[];prompt?:string|string[]}>}){
  const profile=await requireProfile('/hoi-dap');
  if(!profile)return <AuthUnavailable retry="/hoi-dap"/>;
  const query=await searchParams;
  const ids=Array.isArray(query.resultId)?query.resultId:query.resultId?[query.resultId]:[];
  const valid=ids.length<=50&&ids.every(id=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id));
  const selected=valid?[...new Set(ids)]:[];
  const rawPrompt=Array.isArray(query.prompt)?query.prompt[0]:query.prompt;
  const initialPrompt=typeof rawPrompt==='string'?rawPrompt.trim().slice(0,1500):undefined;
  return <Chat key={selected.join(':')+(valid?'':':invalid')+(initialPrompt?':p':'')} resultIds={selected} invalidSelection={!valid}
    initialPrompt={initialPrompt}
    qwenEnabled={process.env.SMARTGYM_QWEN_ENABLED === 'true'}
    geminiEnabled={process.env.SMARTGYM_GEMINI_ENABLED === 'true'}/>;
}
