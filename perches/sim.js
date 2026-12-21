// Moteur du jeu : physique Box2D (planck), sans affichage ni réseau.
// Tourne chez l'hôte ; l'invité ne reçoit que des instantanés (voir snapshot()).
(function (root) {
  const P = root.planck || require('planck');
  const V = (x, y) => new P.Vec2(x, y);

  // Tous les réglages de sensation de jeu sont ici (mètres, kilos, secondes).
  const T = {
    gravity: 14, half: 10, goal: 8.8, cable: 6.6, rope: 2.5, ballR: 0.5,
    spawn: 5.2, leg: 0.9, gripY: 0.45,
    front: 4.0, back: 0.7,          // longueur de perche devant / derrière les mains
    run: 6.2, accel: 34, air: 5,
    poleSpeed: 2.5, poleUp: 3.2,    // rad/s
    poleTorque: 1500, poleFree: 70, // appui au sol / perche libre
    poleMax: 1.35, poleMin: -1.95,  // angles extrêmes (0 = horizontale vers l'avant)
    stun: 1.1, stunHit: 9, win: 5
  };
  const GROUND = 1, BALL = 2, CORE = 4, LEG = 8, POLE = 16;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class Rider {
    constructor(world, i) {
      this.i = i; this.s = i ? -1 : 1; this.world = world;
      this.input = { l: 0, r: 0, u: 0, d: 0 };
      this.build();
    }
    build() {
      const w = this.world, s = this.s, i = this.i, x = -s * T.spawn, y = T.leg;
      const g = -(i + 1), tag = kind => ({ kind, i });
      const fx = (cat, mask, density, friction = 0.4) =>
        ({ filterCategoryBits: cat, filterMaskBits: mask, filterGroupIndex: g, density, friction, restitution: 0.1 });
      const c = this.core = w.createBody({ type: 'dynamic', position: V(x, y), fixedRotation: true, bullet: true, userData: tag('core') });
      const cf = fx(CORE, GROUND | BALL | LEG | POLE, 10);
      c.createFixture(new P.Box(0.17, 0.33, V(0, 0.36), 0), cf);
      c.createFixture(new P.Circle(V(0, 0.95), 0.25), { ...cf, density: 3 });
      // jambes : cuisse + tibia, deux fois
      this.legs = [0, 1].map(() => {
        const mk = (len, yy, d) => {
          const b = w.createBody({ type: 'dynamic', position: V(x, yy - len / 2), bullet: true, userData: tag('leg') });
          b.createFixture(new P.Box(0.08, len / 2), fx(LEG, BALL | CORE | GROUND, d, 0.1));
          return b;
        };
        const th = mk(0.45, y, 6), sh = mk(0.45, y - 0.45, 9);
        const hip = w.createJoint(new P.RevoluteJoint({ enableMotor: true, maxMotorTorque: 60, enableLimit: true, lowerAngle: -2, upperAngle: 2 }, c, th, V(x, y)));
        const knee = w.createJoint(new P.RevoluteJoint({ enableMotor: true, maxMotorTorque: 40, enableLimit: true, lowerAngle: s > 0 ? -2 : -0.05, upperAngle: s > 0 ? 0.05 : 2 }, th, sh, V(x, y - 0.45)));
        return { th, sh, hip, knee };
      });
      // perche
      const L = T.front + T.back, gx = x, gy = y + T.gripY;
      this.pole = w.createBody({ type: 'dynamic', position: V(gx + s * (T.front - T.back) / 2, gy), bullet: true, userData: tag('pole') });
      this.pole.createFixture(new P.Box(L / 2, 0.045), fx(POLE, GROUND | BALL | CORE, 1.6, 3));
      this.grip = w.createJoint(new P.RevoluteJoint({ enableMotor: true, maxMotorTorque: T.poleFree }, c, this.pole, V(gx, gy)));
      this.target = 0.25; this.solid = true; this.phase = 0; this.stun = 0; this.planted = false; this.grounded = false; this.vault = 0; this.bend = 0;
    }
    destroy() { for (const b of [this.core, this.pole, ...this.legs.flatMap(l => [l.th, l.sh])]) this.world.destroyBody(b); }
    // angle de la perche, positif = vers le haut, quel que soit le côté
    get angle() { return this.pole.getAngle() * this.s; }
    knock() { if (this.stun <= 0) { this.stun = T.stun; this.core.setFixedRotation(false); this.core.resetMassData(); return true; } return false; }
    step(dt) {
      const { core, s, pole } = this, I = this.input, p = core.getPosition(), v = core.getLinearVelocity();
      this.planted = false;
      for (let e = pole.getContactList(); e; e = e.next)
        if (e.contact.isTouching() && e.other.getUserData()?.kind === 'ground' && this.angle < 0) this.planted = true;
      if (this.stun > 0) {
        this.stun -= dt; this.grounded = false; this.bend *= 0.9;
        this.grip.setMaxMotorTorque(3); this.grip.setMotorSpeed(0);
        for (const l of this.legs) { l.hip.setMaxMotorTorque(1); l.knee.setMaxMotorTorque(1); }
        if (this.stun <= 0) {
          core.setAngle(Math.atan2(Math.sin(core.getAngle()), Math.cos(core.getAngle())));
          core.setFixedRotation(true); this.target = clamp(this.angle, T.poleMin, T.poleMax);
        }
        return;
      }
      // appui des jambes : ressort vertical sous les hanches
      this.grounded = p.y < T.leg + 0.12 && v.y < 2.5;
      const dir = I.r - I.l, m = 6;
      if (this.grounded) {
        core.applyForceToCenter(V(0, m * clamp(420 * (T.leg - p.y) - 32 * v.y + T.gravity * 1.25, 0, 260)), true);
        const dv = clamp(dir * T.run - v.x, -T.accel * dt, T.accel * dt);
        core.applyLinearImpulse(V(dv * m, 0), core.getWorldCenter(), true);
        this.phase += v.x * s * dt * 2.6;
      } else core.applyForceToCenter(V(dir * T.air * m, 0), true);

      // perche : on vise un angle, un moteur l'y amène ; bloquée au sol, elle soulève le coureur
      if (Math.abs(pole.getAngle()) > Math.PI) pole.setAngle(pole.getAngle() - Math.sign(pole.getAngle()) * 2 * Math.PI);
      const a = this.angle;
      // relâchée en bas, la perche se « rétracte » : elle traverse le sol le temps de revenir devant
      const tip = p.y + T.gripY + Math.sin(a) * T.front;
      if (this.solid ? (!I.d && a < -0.2) : (tip > 0.06 && a > -1.2)) {
        this.solid = !this.solid;
        const f = pole.getFixtureList();
        f.setFilterData({ groupIndex: f.getFilterGroupIndex(), categoryBits: POLE, maskBits: (this.solid ? GROUND : 0) | BALL | CORE });
      }
      if (!this.solid) this.target = Math.min(0.1, Math.max(this.target, a) + 5 * dt);
      else if (I.d) this.target = Math.max(T.poleMin, Math.min(this.target, a + 0.12) - T.poleSpeed * dt);
      else if (I.u) this.target = Math.min(T.poleMax, Math.max(this.target, a - 0.12) + T.poleUp * dt);
      if (this.planted) this.target = Math.max(this.target, a - 0.5);
      const want = clamp((this.target - a) * 12, -T.poleSpeed, this.solid ? T.poleUp : 6) * s;
      this.grip.setMotorSpeed(want - core.getAngularVelocity());
      this.grip.setMaxMotorTorque(this.planted && I.d ? T.poleTorque : this.planted ? 120 : T.poleFree);
      const load = this.planted ? clamp(Math.abs(this.grip.getMotorTorque(1 / dt)) / 700, 0, 1) : 0;
      this.bend += (load - this.bend) * 0.25;

      // buste et jambes : pieds en avant pendant le saut, course au sol
      this.vault = this.grounded ? 0 : this.planted ? 1 : Math.max(0, this.vault - dt * 1.4);
      const k = clamp((-a - 0.35) / 0.9, 0, 1) * (this.vault > 0 ? 1 : 0);
      const lean = this.grounded ? -v.x * 0.03 : s * (0.95 * k * Math.min(1, this.vault * 2));
      const wv = clamp((lean - core.getAngle()) * 9, -7, 7);
      core.setAngularVelocity(core.getAngularVelocity() * 0.6 + wv * 0.4);
      this.legs.forEach((l, n) => {
        let hip, knee, t = 60;
        if (this.grounded) {
          const r = clamp(Math.abs(v.x) / 5, 0, 1), ph = this.phase + n * Math.PI;
          hip = Math.sin(ph) * 0.75 * r; knee = -Math.max(0, Math.cos(ph)) * 1.2 * r - 0.05;
        } else if (this.vault > 0) { hip = 0.3 + 1.1 * k - n * 0.25; knee = -0.9 * (1 - k); t = 90; }
        else { hip = 0.35 - n * 0.6; knee = -0.5; t = 12; }
        l.hip.setMaxMotorTorque(t); l.knee.setMaxMotorTorque(t);
        l.hip.setMotorSpeed(clamp((hip * s - l.hip.getJointAngle()) * 16, -14, 14));
        l.knee.setMotorSpeed(clamp((knee * s - l.knee.getJointAngle()) * 16, -14, 14));
      });
    }
    pack() {
      const p = this.core.getPosition(), r = n => Math.round(n * 1000) / 1000;
      return [r(p.x), r(p.y), r(this.core.getAngle()), r(this.pole.getAngle()),
        ...this.legs.flatMap(l => [r(l.th.getAngle()), r(l.sh.getAngle())]), r(this.bend), this.stun > 0 ? 1 : 0];
    }
  }

  class Game {
    constructor() {
      this.score = [0, 0]; this.t = 0; this.pause = 1; this.winner = -1; this.events = []; this.scorer = -1;
      this.world = new P.World({ gravity: V(0, -T.gravity) });
      const g = this.world.createBody({ userData: { kind: 'ground' } });
      const f = { filterCategoryBits: GROUND, filterMaskBits: 0xffff, friction: 1 };
      g.createFixture(new P.Box(T.half + 4, 1, V(0, -1), 0), f);
      const walls = this.world.createBody({ userData: { kind: 'wall' } });
      for (const s of [-1, 1]) walls.createFixture(new P.Box(0.5, 10, V(s * (T.half + 0.5), 10), 0), { ...f, friction: 0, filterMaskBits: CORE | LEG });
      this.trolley = this.world.createBody({ type: 'dynamic', position: V(0, T.cable), fixedRotation: true, linearDamping: 1.9 });
      this.trolley.createFixture(new P.Box(0.12, 0.06), { density: 34, filterMaskBits: 0 });
      this.world.createJoint(new P.PrismaticJoint({}, g, this.trolley, V(0, T.cable), V(1, 0)));
      this.ball = this.world.createBody({ type: 'dynamic', position: V(0, T.cable - T.rope), linearDamping: 0.25, angularDamping: 1, bullet: true, userData: { kind: 'ball' } });
      this.ball.createFixture(new P.Circle(T.ballR), { density: 1.3, restitution: 0.55, friction: 0.3, filterCategoryBits: BALL, filterMaskBits: CORE | LEG | POLE });
      this.world.createJoint(new P.DistanceJoint({ length: T.rope }, this.trolley, this.ball, this.trolley.getPosition(), this.ball.getPosition()));
      this.riders = [0, 1].map(i => new Rider(this.world, i));
      this.hits = [];
      this.world.on('post-solve', (c, imp) => {
        const a = c.getFixtureA().getBody().getUserData(), b = c.getFixtureB().getBody().getUserData(), n = Math.max(...imp.normalImpulses);
        if (a && b) this.hits.push([a, b, n]);
      });
      this.lastKick = 0;
    }
    reset() {
      this.riders.forEach(r => { r.destroy(); r.build(); });
      this.trolley.setTransform(V(0, T.cable), 0); this.ball.setTransform(V(0, T.cable - T.rope), 0);
      for (const b of [this.trolley, this.ball]) { b.setLinearVelocity(V(0, 0)); b.setAngularVelocity(0); }
    }
    step(dt = 1 / 60) {
      this.t += dt;
      if (this.pause > 0) {
        this.pause -= dt;
        if (this.scorer < 0 || this.winner >= 0) { if (this.winner < 0) return; }
        else if (this.pause <= 0) { this.reset(); this.scorer = -1; this.pause = 0.7; return; }
      }
      this.riders.forEach(r => r.step(dt));
      this.hits.length = 0;
      this.world.step(dt, 10, 6);
      for (const [a, b, n] of this.hits) for (const [p, q] of [[a, b], [b, a]]) {
        if (q.kind === 'core' && p.i !== undefined && p.i !== q.i && n > T.stunHit && this.riders[q.i].knock()) this.events.push('knock');
        if (q.kind === 'ball' && n > 0.8 && this.t - this.lastKick > 0.12) { this.lastKick = this.t; this.events.push('kick'); }
      }
      const x = this.trolley.getPosition().x;
      if (this.scorer < 0 && Math.abs(x) >= T.goal) {
        this.scorer = x > 0 ? 0 : 1; this.score[this.scorer]++; this.pause = 1.8; this.events.push('goal');
        if (this.score[this.scorer] >= T.win) this.winner = this.scorer;
      }
      if (Math.abs(x) > T.half - 0.4) this.trolley.setLinearVelocity(V(-Math.sign(x), 0));
    }
    snapshot() {
      const b = this.ball.getPosition(), r = n => Math.round(n * 1000) / 1000, ev = this.events; this.events = [];
      return { t: r(this.t), a: this.riders[0].pack(), b: this.riders[1].pack(), k: [r(this.trolley.getPosition().x), r(b.x), r(b.y)], s: [...this.score], g: this.scorer, w: this.winner, e: ev };
    }
  }

  // Adversaire : se place derrière le lampion, prend son élan, plante la perche, saute.
  class Bot {
    constructor(i, level = 1) { this.i = i; this.level = level; this.mode = 'run'; this.t = 0; this.jit = 0; }
    think(game, dt) {
      const r = game.riders[this.i], s = r.s, p = r.core.getPosition(), v = r.core.getLinearVelocity();
      const d = (game.ball.getPosition().x - p.x) * s, vx = v.x * s, a = r.angle, k = { f: 0, b: 0, u: 0, d: 0 };
      this.t += dt;
      const room = (p.x * s) + T.half; // place derrière soi
      if (this.mode === 'run') {
        if (d < 2.6 && room > 0.9) this.mode = 'back';
        else { k.f = 1; if (a > -0.1) k.d = 1; else if (a < -0.2) k.u = 1;
          if (r.grounded && ((d < 4.6 + this.jit && vx > 3.5) || d < 3.2)) { this.mode = 'vault'; this.t = 0; } }
      } else if (this.mode === 'back') {
        k.b = 1; k.u = a < 0.3 ? 1 : 0;
        if (d > 6.2 || room < 0.9) this.mode = 'run';
      } else {
        k.f = 1; k.d = this.t < 0.85 ? 1 : 0; k.u = this.t > 1 ? 1 : 0;
        if (this.t > 0.4 && r.grounded && !r.planted || this.t > 2.2) { this.mode = 'run'; this.jit = (Math.random() - 0.5) * 2.4 * (1 - this.level); }
      }
      r.input = { l: s > 0 ? k.b : k.f, r: s > 0 ? k.f : k.b, u: k.u, d: k.d };
    }
  }
  root.Sim = { T, Game, Bot };
  if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);
