import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// The full legacy M2 snapshot collides with the archived mountain_climbers in migration 023.
// Keep the strict importer's ownership, revision, classification and conflict checks intact.
export async function poseCatalog() {
  const source = new URL('../backend/apps/catalog/data/smartgym-m2.json', import.meta.url);
  const data = JSON.parse(await readFile(source, 'utf8'));
  if (data.approval !== 'development-only') throw new Error('Unexpected catalog source');
  const ids = new Set(['bodyweight_squat', 'push_up', 'jumping_jacks', 'reverse_crunch', 'high_knees', 'butt_kicks']);
  const revision = data.revision + '-pose-six';
  const exercises = data.exercises.filter(row => ids.has(row.id))
    .map(row => ({ ...row, publishedRevision: revision }));
  if (new Set(exercises.map(row => row.id)).size !== ids.size || exercises.length !== ids.size)
    throw new Error('Expected six distinct Pose exercises');
  return { ...data, revision, exercises };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = new URL('../.local/pose-six.json', import.meta.url);
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, JSON.stringify(await poseCatalog(), null, 2) + '\n', { flag: 'wx' });
  console.log('Created .local/pose-six.json for local use. No database was modified.');
}
