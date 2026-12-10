"""Registers the model versions the Pose service runs, without touching the knowledge base.

The KB label catalog records the weights, schema version and thresholds that were current when the
KB was built. Pose has since shipped retrained weights with the same label table, so the RAG service
rejected every real observation. Only those model facts are replaced here; labels, meanings,
criteria links, chunks and the KB version are left exactly as published.
"""

def register_models(catalog: dict, models: list) -> list:
    """Updates catalog['exercises'] in place and returns the exercises that changed."""
    changed = []
    for model in models:
        matches = [(code, spec) for code, spec in catalog['exercises'].items() if spec['model_exercise'] == model['poseId']]
        if len(matches) != 1:
            continue  # An exercise the KB does not describe stays unsupported.
        code, spec = matches[0]
        deployed = {label['key']: label for label in model['labels']}
        published = {label['key']: label for label in spec['labels']}
        # A different label table means different meanings: that needs a KB review, not a version bump.
        if set(deployed) != set(published) or any(
                (deployed[k]['kind'], deployed[k]['raw_label']) != (published[k]['kind'], published[k]['raw_label']) for k in deployed):
            raise ValueError('Deployed label table differs from the knowledge base for ' + code)
        spec['schema_version'], spec['model_sha256'] = model['schemaVersion'], model['sha256']
        for key, label in published.items():
            for field in ('threshold', 'calibrated', 'rep_supported', 'window_supported'):
                if field in deployed[key]:
                    label[field] = deployed[key][field]
        changed.append(code)
    return changed
