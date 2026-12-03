import { PPDT_STIMULI, GD_TOPICS } from '../data/ssbContent.js';

const rooms = new Map();

function sanitizeRoom(room) {
  return {
    code: room.code,
    mode: room.mode,
    phase: room.phase, // lobby | viewing | writing | narration | gd | voting | report
    timeLeft: room.timeLeft,
    stimulus: room.stimulus,
    topic: room.topic,
    currentNarratorId: room.currentNarratorId,
    participants: room.participants.map((p) => ({
      id: p.id,
      name: p.name,
      chest: p.chest,
      hasStory: Boolean(p.story?.trim()),
      narrated: p.narrated,
      votes: p.votes || 0
    })),
    transcript: room.transcript.slice(-60),
    gtoBanner: room.gtoBanner,
    votesByUser: room.votesByUser
  };
}

export function setupPpdtArenaSockets(io) {
  setInterval(() => {
    for (const [code, room] of rooms.entries()) {
      if (['viewing', 'writing', 'narration', 'gd'].includes(room.phase)) {
        room.timeLeft = Math.max(0, room.timeLeft - 1);
        if (room.timeLeft === 0) {
          if (room.phase === 'viewing') {
            room.phase = 'writing';
            room.timeLeft = 240;
            room.gtoBanner = {
              type: 'info',
              text: 'GTO Moderator: 30s Picture viewing ended. Write your PPDT story now (4:00).'
            };
          } else if (room.phase === 'writing') {
            room.phase = 'narration';
            const first = room.participants[0];
            room.currentNarratorId = first ? first.id : null;
            room.timeLeft = 60;
            room.gtoBanner = {
              type: 'info',
              text: `GTO Moderator: Individual Narration started. ${first ? `Chest #${first.chest} (${first.name})` : 'Candidate'} has 60s. Others must remain silent.`
            };
          } else if (room.phase === 'narration') {
            const currentIdx = room.participants.findIndex((p) => p.id === room.currentNarratorId);
            if (currentIdx !== -1) room.participants[currentIdx].narrated = true;
            const next = room.participants[currentIdx + 1];
            if (next) {
              room.currentNarratorId = next.id;
              room.timeLeft = 60;
              room.gtoBanner = {
                type: 'info',
                text: `GTO Moderator: Next narrator — Chest #${next.chest} (${next.name}), 60 seconds.`
              };
            } else {
              room.phase = 'gd';
              room.currentNarratorId = null;
              room.timeLeft = 600;
              room.gtoBanner = {
                type: 'positive',
                text: 'GTO Moderator: All individual narrations complete! Open Group Discussion (10:00) begins now.'
              };
            }
          } else if (room.phase === 'gd') {
            room.phase = 'voting';
            room.timeLeft = 0;
            room.gtoBanner = {
              type: 'positive',
              text: 'GTO Moderator: Group Discussion bell rung! Cast your vote for the consensus story/speaker.'
            };
          }
        }
        io.to(code).emit('room:state', sanitizeRoom(room));
      }
    }
  }, 1000);

  io.on('connection', (socket) => {
    socket.on('room:join', ({ code, name, chest, mode = 'ppdt' }) => {
      const cleanCode = (code || 'ALPHA1').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ALPHA1';
      let room = rooms.get(cleanCode);
      if (!room) {
        room = {
          code: cleanCode,
          mode,
          phase: 'lobby',
          timeLeft: 0,
          stimulus: PPDT_STIMULI[0],
          topic: GD_TOPICS[0],
          currentNarratorId: null,
          participants: [],
          transcript: [],
          votesByUser: {},
          gtoBanner: {
            type: 'info',
            text: `GTO Moderator: Room ${cleanCode} ready. Waiting for candidates (up to 10) to start.`
          }
        };
        rooms.set(cleanCode, room);
      }

      if (room.participants.length >= 10 && !room.participants.some((p) => p.id === socket.id)) {
        socket.emit('room:error', 'Room is full (max 10 candidates).');
        return;
      }

      socket.join(cleanCode);
      socket.data.roomCode = cleanCode;

      const existing = room.participants.find((p) => p.id === socket.id);
      if (!existing) {
        room.participants.push({
          id: socket.id,
          name: name || `Candidate ${room.participants.length + 1}`,
          chest: Number(chest) || room.participants.length + 1,
          story: '',
          narrated: false,
          votes: 0
        });
      }

      io.to(cleanCode).emit('room:state', sanitizeRoom(room));
    });

    socket.on('room:start', ({ code, mode }) => {
      const room = rooms.get((code || '').toUpperCase());
      if (!room) return;
      room.mode = mode || room.mode;
      if (room.mode === 'ppdt') {
        room.phase = 'viewing';
        room.timeLeft = 30;
        room.gtoBanner = {
          type: 'info',
          text: 'GTO Moderator: Observe the hazy PPDT picture carefully for 30 seconds.'
        };
      } else {
        room.phase = 'gd';
        room.timeLeft = 600;
        room.gtoBanner = {
          type: 'info',
          text: `GTO Moderator: Direct Group Discussion started (${room.topic.title}).`
        };
      }
      io.to(room.code).emit('room:state', sanitizeRoom(room));
    });

    socket.on('room:advance_phase', ({ code, phase }) => {
      const room = rooms.get((code || '').toUpperCase());
      if (!room) return;
      room.phase = phase;
      if (phase === 'narration') {
        const first = room.participants[0];
        room.currentNarratorId = first ? first.id : null;
        room.timeLeft = 60;
      } else if (phase === 'gd') {
        room.currentNarratorId = null;
        room.timeLeft = 600;
      } else if (phase === 'voting') {
        room.currentNarratorId = null;
        room.timeLeft = 0;
      }
      io.to(room.code).emit('room:state', sanitizeRoom(room));
    });

    socket.on('room:submit_story', ({ code, story }) => {
      const room = rooms.get((code || '').toUpperCase());
      if (!room) return;
      const p = room.participants.find((x) => x.id === socket.id);
      if (p) p.story = story || '';
      io.to(room.code).emit('room:state', sanitizeRoom(room));
    });

    socket.on('room:speak', ({ code, text }) => {
      const room = rooms.get((code || '').toUpperCase());
      if (!room || !text?.trim()) return;
      const p = room.participants.find((x) => x.id === socket.id);
      if (!p) return;

      // GTO Interruption Detection during Individual Narration
      if (room.phase === 'narration' && room.currentNarratorId && room.currentNarratorId !== socket.id) {
        room.gtoBanner = {
          type: 'warning',
          text: `GTO Moderator Flag: Chest #${p.chest} (${p.name}) interrupted during individual narration! Wait for your 60s turn.`
        };
      }

      room.transcript.push({
        id: crypto.randomUUID(),
        senderId: socket.id,
        chest: p.chest,
        name: p.name,
        text: text.trim(),
        phase: room.phase,
        timestamp: new Date().toISOString()
      });

      io.to(room.code).emit('room:state', sanitizeRoom(room));
    });

    socket.on('room:vote', ({ code, targetParticipantId }) => {
      const room = rooms.get((code || '').toUpperCase());
      if (!room) return;
      room.votesByUser[socket.id] = targetParticipantId;
      for (const p of room.participants) p.votes = 0;
      for (const votedId of Object.values(room.votesByUser)) {
        const target = room.participants.find((x) => x.id === votedId);
        if (target) target.votes += 1;
      }
      io.to(room.code).emit('room:state', sanitizeRoom(room));
    });

    // WebRTC peer signaling for live voice rooms
    socket.on('webrtc:signal', ({ to, signal }) => {
      if (to) {
        io.to(to).emit('webrtc:signal', { from: socket.id, signal });
      }
    });

    socket.on('disconnect', () => {
      const code = socket.data.roomCode;
      if (!code) return;
      const room = rooms.get(code);
      if (!room) return;
      room.participants = room.participants.filter((p) => p.id !== socket.id);
      if (room.participants.length === 0) {
        rooms.delete(code);
      } else {
        io.to(code).emit('room:state', sanitizeRoom(room));
      }
    });
  });
}
