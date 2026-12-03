import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../../data');
const dbPath = path.join(dataDir, 'db.json');

const DEFAULT_DB = {
  piq: {
    fullName: 'Aarav Sharma',
    chestNo: '14',
    age: '21',
    hometown: 'Dehradun, Uttarakhand',
    fatherOccupation: 'Retired Subedar, Indian Army',
    motherOccupation: 'School Teacher',
    siblings: '1 younger sister (Class 12)',
    tenthPercent: '92.4%',
    twelfthPercent: '88.6%',
    graduationDegree: 'B.Tech in Computer Science & Engineering',
    graduationScore: '8.3 CGPA (drop to 7.4 in 5th sem due to hackathon & illness)',
    gapYears: 'None',
    nccOrSports: 'NCC B-Certificate, College Basketball Team Vice-Captain, Inter-NIT 400m runner',
    hobbies: 'Trekking in Garhwal, Long-distance running, Building IoT prototypes, Reading military history',
    engineeringProject: 'Real-time Autonomous Drone Obstacle Avoidance using Edge Vision & LoRa telemetry',
    achievements: 'Smart India Hackathon Finalist, Organized college blood donation camp (180 units)',
    weakness: 'Sometimes over-commits to multiple technical clubs before exams',
    preferredEntry: 'CDS / AFCAT / TGC (Indian Army / IAF)'
  },
  sessions: []
};

function ensureDb() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify(DEFAULT_DB, null, 2), 'utf8');
  }
}

export function readDb() {
  ensureDb();
  try {
    const raw = fs.readFileSync(dbPath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      piq: { ...DEFAULT_DB.piq, ...(parsed.piq || {}) },
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
    };
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

export function writeDb(nextDb) {
  ensureDb();
  const tmpPath = `${dbPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextDb, null, 2), 'utf8');
  fs.renameSync(tmpPath, dbPath);
}

export function getPiq() {
  return readDb().piq;
}

export function savePiq(piqUpdates) {
  const db = readDb();
  db.piq = { ...db.piq, ...piqUpdates, updatedAt: new Date().toISOString() };
  writeDb(db);
  return db.piq;
}

export function listSessions(filterType = null) {
  const { sessions } = readDb();
  const ordered = [...sessions].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return filterType ? ordered.filter((s) => s.module === filterType) : ordered;
}

export function addSession(sessionRecord) {
  const db = readDb();
  const record = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...sessionRecord
  };
  db.sessions.push(record);
  writeDb(db);
  return record;
}

export function clearSessions() {
  const db = readDb();
  db.sessions = [];
  writeDb(db);
}
