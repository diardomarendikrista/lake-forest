// Jalankan semua bake secara paralel; tidak ada yang saling bergantung.
import { spawn } from 'node:child_process';
const py = '.venv/Scripts/python';
const jobs = [[py, 'tools/data/bake_sky.py'], [py, 'tools/data/bake_terrain.py'], [py, 'tools/data/bake_foliage.py'], ['node', 'tools/data/bake_models.mjs']];
const codes = await Promise.all(jobs.map(([c, a]) => new Promise((r) => spawn(c, [a], { stdio: 'inherit' }).on('close', r))));
process.exit(codes.some(Boolean) ? 1 : 0);
