// Логика комнат. Отдельно от server.js, чтобы можно было тестировать.
module.exports = function attach(io) {
  const rooms = new Map(); // room -> Map(peerId -> { sid, p })

  const clean = (p) => {
    const o = {};
    if (!p || typeof p !== 'object' || Array.isArray(p)) return o;
    let n = 0;
    for (const k of Object.keys(p)) {
      if (++n > 40) break;
      o[k] = p[k];
    }
    return o;
  };

  io.on('connection', (socket) => {
    const mine = new Map(); // "room|id" -> { room, id }

    const drop = (room, id) => {
      const r = rooms.get(room);
      const e = r && r.get(id);
      if (!e || e.sid !== socket.id) return;
      r.delete(id);
      if (!r.size) rooms.delete(room);
      io.to(room).emit('gone', { room, id });
    };

    socket.on('join', (d, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        if (!d || typeof d.room !== 'string' || typeof d.id !== 'string') return reply({ error: 'bad_request' });
        const room = d.room.slice(0, 40), id = d.id.slice(0, 40);
        let r = rooms.get(room);
        if (!r) { r = new Map(); rooms.set(room, r); }
        const prev = r.get(id);
        const p = Object.assign({}, prev ? prev.p : {}, clean(d.p));
        r.set(id, { sid: socket.id, p });
        mine.set(room + '|' + id, { room, id });
        socket.join(room);
        const peers = {};
        for (const [pid, e] of r) peers[pid] = e.p;
        socket.emit('state', { room, peers });
        socket.to(room).emit('p', { room, id, p });
        reply({ ok: true });
      } catch (e) { reply({ error: 'server_error' }); }
    });

    socket.on('presence', (d) => {
      try {
        if (!d || typeof d.room !== 'string' || typeof d.id !== 'string') return;
        const r = rooms.get(d.room), e = r && r.get(d.id);
        if (!e || e.sid !== socket.id) return;
        const part = clean(d.p);
        Object.assign(e.p, part);
        socket.to(d.room).emit('p', { room: d.room, id: d.id, p: part });
      } catch (e) {}
    });

    socket.on('leave', (d) => {
      try {
        if (!d || typeof d.room !== 'string' || typeof d.id !== 'string') return;
        drop(d.room, d.id);
        mine.delete(d.room + '|' + d.id);
        let still = false;
        for (const m of mine.values()) if (m.room === d.room) still = true;
        if (!still) socket.leave(d.room);
      } catch (e) {}
    });

    socket.on('disconnect', () => {
      for (const m of mine.values()) drop(m.room, m.id);
      mine.clear();
    });
  });
};
