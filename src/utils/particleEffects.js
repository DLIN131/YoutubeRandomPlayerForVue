// 主題粒子特效：一張 <canvas> 鋪在網站背景（所有內容下面），每個主題一種粒子。
// 省效能的做法：
// - 光暈、花瓣、葉子先畫成小圖，每格只是貼圖（不用 shadowBlur）
// - 依「特效強度」限制每秒張數、解析度與粒子數量；數量也跟著視窗大小調整
// - 分頁看不到時整個停下；關掉開關時元件卸載，完全不占資源

const TAU = Math.PI * 2
const rand = (min, max) => min + Math.random() * (max - min)
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`

// 特效強度：density 粒子數量倍率、fps 每秒最多幾張、dpr 最高解析度倍率
export const QUALITY = {
  low: { density: 0.45, fps: 30, dpr: 1 },
  normal: { density: 1, fps: 60, dpr: 1.5 },
  high: { density: 1.8, fps: 60, dpr: 2 }
}

// 依畫面面積和強度算粒子數量（以 1280×800 為基準）
const count = (base, env) => Math.max(3, Math.round(base * env.density * Math.min(2.2, Math.max(0.35, (env.w * env.h) / (1280 * 800)))))

/* ---------------- 小圖（只畫一次） ---------------- */
const sprites = new Map()
const cached = (key, size, draw) => {
  if (sprites.has(key)) return sprites.get(key)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d'), size)
  sprites.set(key, canvas)
  return canvas
}

// 圓形光暈；core 是中心白點的大小（0 = 沒有白點，柔和的散景）
const glow = (color, core = 0.12) => cached(`glow|${color}|${core}`, 64, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  if (core > 0) {
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(core, rgba(color, 1))
  } else {
    grad.addColorStop(0, rgba(color, 0.9))
  }
  grad.addColorStop(0.35, rgba(color, 0.35))
  grad.addColorStop(1, rgba(color, 0))
  g.fillStyle = grad
  g.fillRect(0, 0, s, s)
})

// 櫻花瓣：尖端有個小缺口
const petal = (light, deep) => cached(`petal|${light}|${deep}`, 48, (g, s) => {
  const k = s / 32
  g.scale(k, k)
  g.beginPath()
  g.moveTo(16, 30)
  g.bezierCurveTo(3, 22, 4, 7, 12, 3)
  g.lineTo(16, 7.5)
  g.lineTo(20, 3)
  g.bezierCurveTo(28, 7, 29, 22, 16, 30)
  g.closePath()
  const grad = g.createLinearGradient(16, 30, 16, 3)
  grad.addColorStop(0, rgba(light, 1))
  grad.addColorStop(1, rgba(deep, 1))
  g.fillStyle = grad
  g.fill()
})

// 葉子：中間一條葉脈
const leaf = (color, vein) => cached(`leaf|${color}`, 48, (g, s) => {
  const k = s / 32
  g.scale(k, k)
  g.beginPath()
  g.moveTo(16, 2)
  g.quadraticCurveTo(30, 15, 16, 30)
  g.quadraticCurveTo(2, 15, 16, 2)
  g.fillStyle = rgba(color, 1)
  g.fill()
  g.strokeStyle = rgba(vein, 0.8)
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(16, 4)
  g.lineTo(16, 29)
  g.stroke()
})

/* ---------------- 共用小工具 ---------------- */

// 滑鼠附近的粒子被推開（strength 負數 = 被吸過去）
const pushFromPointer = (p, pointer, strength, radius = 150) => {
  if (!pointer.active) return
  const dx = p.x - pointer.x
  const dy = p.y - pointer.y
  const d2 = dx * dx + dy * dy
  if (d2 > radius * radius || d2 < 1) return
  const d = Math.sqrt(d2)
  const force = (1 - d / radius) * strength
  p.vx += (dx / d) * force
  p.vy += (dy / d) * force
}

// 推力慢慢消失（和每秒幾張無關）
const damp = (p, dt, rate = 0.93) => {
  const k = Math.pow(rate, dt * 60)
  p.vx *= k
  p.vy *= k
}

// 超出畫面就從另一邊回來
const wrap = (p, w, h, margin = 40) => {
  if (p.x < -margin) p.x = w + margin
  else if (p.x > w + margin) p.x = -margin
  if (p.y < -margin) p.y = h + margin
  else if (p.y > h + margin) p.y = -margin
}

const drawSprite = (ctx, sprite, x, y, size, alpha) => {
  if (alpha <= 0.01) return
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size)
}

// 會翻轉、旋轉的飄落物（花瓣、葉子）
const drawTumbling = (ctx, p) => {
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(p.rot)
  ctx.scale(Math.cos(p.flip), 1)
  ctx.globalAlpha = p.alpha
  ctx.drawImage(p.sprite, -p.size / 2, -p.size / 2, p.size, p.size)
  ctx.restore()
}

// 流星：每隔一段時間從上方劃過
const meteorShower = (env, { every, color }) => {
  const meteors = []
  let next = rand(1, every[0])
  return (ctx, dt) => {
    next -= dt
    if (next <= 0) {
      next = rand(every[0], every[1])
      const angle = rand(0.35, 0.6)
      const speed = rand(700, 1100)
      const fromLeft = Math.random() < 0.5
      meteors.push({
        x: fromLeft ? rand(-50, env.w * 0.5) : rand(env.w * 0.5, env.w + 50),
        y: rand(-40, env.h * 0.3),
        vx: (fromLeft ? 1 : -1) * Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        max: rand(0.7, 1.2)
      })
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i]
      m.life += dt
      m.x += m.vx * dt
      m.y += m.vy * dt
      if (m.life > m.max) {
        meteors.splice(i, 1)
        continue
      }
      const fade = Math.sin((m.life / m.max) * Math.PI)
      const tail = 0.16
      const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * tail, m.y - m.vy * tail)
      grad.addColorStop(0, rgba([255, 255, 255], 0.9 * fade))
      grad.addColorStop(0.25, rgba(color, 0.5 * fade))
      grad.addColorStop(1, rgba(color, 0))
      ctx.globalAlpha = 1
      ctx.strokeStyle = grad
      ctx.lineWidth = 1.6
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(m.x, m.y)
      ctx.lineTo(m.x - m.vx * tail, m.y - m.vy * tail)
      ctx.stroke()
      drawSprite(ctx, glow(color, 0.3), m.x, m.y, 16, fade)
    }
  }
}

/* ---------------- 各主題的特效 ---------------- */
// 每個特效：(env) => { step(ctx, dt, t, pointer), burst: 點一下噴出的光點顏色 }

const EFFECTS = {
  // 預設：上升的光點 + 柔和散景 + 偶爾流星
  default (env) {
    const colors = [[129, 140, 248], [34, 211, 238], [167, 139, 250]]
    const orbs = Array.from({ length: count(9, env) }, () => ({
      x: rand(0, env.w),
      y: rand(0, env.h),
      vx: 0,
      vy: 0,
      size: rand(90, 220),
      speed: rand(4, 12),
      phase: rand(0, TAU),
      alpha: rand(0.08, 0.18),
      sprite: glow(pick(colors), 0)
    }))
    const motes = Array.from({ length: count(78, env) }, () => ({
      x: rand(0, env.w),
      y: rand(0, env.h),
      vx: 0,
      vy: 0,
      size: rand(6, 16),
      speed: rand(10, 32),
      sway: rand(8, 24),
      phase: rand(0, TAU),
      twinkle: rand(1, 3),
      sprite: glow(pick(colors))
    }))
    const meteors = meteorShower(env, { every: [5, 11], color: [165, 180, 252] })
    return {
      burst: colors,
      step (ctx, dt, t, pointer) {
        for (const o of orbs) {
          o.x += Math.cos(t * 0.1 + o.phase) * o.speed * dt
          o.y -= o.speed * 0.6 * dt
          wrap(o, env.w, env.h, o.size)
          drawSprite(ctx, o.sprite, o.x, o.y, o.size, o.alpha * (0.75 + 0.25 * Math.sin(t * 0.5 + o.phase)))
        }
        for (const m of motes) {
          pushFromPointer(m, pointer, 7)
          damp(m, dt)
          m.x += (Math.sin(t * 0.7 + m.phase) * m.sway * 0.05 + m.vx) * dt * 20
          m.y += (-m.speed + m.vy * 20) * dt
          wrap(m, env.w, env.h)
          drawSprite(ctx, m.sprite, m.x, m.y, m.size, 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * m.twinkle + m.phase)))
        }
        meteors(ctx, dt)
      }
    }
  },

  // 賽博風：數位雨 + 偶爾的故障橫條
  cyber (env) {
    const font = 16
    const glyphs = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789ABCDEF<>/{}#$'
    const columns = Math.max(1, Math.floor(env.w / font))
    const makeDrop = (initial) => ({
      col: Math.floor(rand(0, columns)),
      y: initial ? rand(-env.h, env.h) : rand(-env.h * 0.6, -40),
      speed: rand(70, 190),
      chars: Array.from({ length: Math.floor(rand(8, 22)) }, () => pick(glyphs))
    })
    const drops = Array.from({ length: count(55, env) }, () => makeDrop(true))
    const pink = [255, 31, 200]
    const cyan = [0, 240, 255]
    let glitch = null
    let nextGlitch = rand(2, 5)
    return {
      burst: [cyan, pink, [245, 255, 58]],
      step (ctx, dt, t, pointer) {
        ctx.font = `600 ${font}px ui-monospace, Consolas, monospace`
        ctx.textBaseline = 'top'
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i]
          const x = d.col * font
          // 滑鼠附近的雨下得比較快
          const boost = pointer.active && Math.abs(pointer.x - x) < 90 ? 2.2 : 1
          d.y += d.speed * boost * dt
          if (Math.random() < 0.06) d.chars[Math.floor(rand(0, d.chars.length))] = pick(glyphs)
          const len = d.chars.length
          if (d.y - len * font > env.h) {
            drops[i] = makeDrop(false)
            continue
          }
          for (let k = 0; k < len; k++) {
            const y = d.y - k * font
            if (y < -font || y > env.h) continue
            const fade = 1 - k / len
            ctx.globalAlpha = k === 0 ? 0.85 : 0.42 * fade
            ctx.fillStyle = k === 0 ? '#e6ffff' : rgba(k < 4 ? cyan : pink, 1)
            ctx.fillText(d.chars[k], x, y)
          }
        }
        nextGlitch -= dt
        if (nextGlitch <= 0) {
          nextGlitch = rand(1.5, 5)
          glitch = { y: rand(0, env.h), h: rand(2, 10), life: rand(0.08, 0.18), shift: rand(-30, 30) }
        }
        if (glitch) {
          glitch.life -= dt
          ctx.globalAlpha = 0.28
          ctx.fillStyle = rgba(pink, 1)
          ctx.fillRect(0, glitch.y, env.w, glitch.h)
          ctx.globalAlpha = 0.2
          ctx.fillStyle = rgba(cyan, 1)
          ctx.fillRect(glitch.shift, glitch.y + glitch.h, env.w, glitch.h / 2)
          if (glitch.life <= 0) glitch = null
        }
      }
    }
  },

  // 櫻花：會翻轉的花瓣隨風飄落，偶爾一陣強風
  sakura (env) {
    const tints = [
      petal([255, 236, 244], [249, 168, 212]),
      petal([255, 228, 240], [244, 114, 182]),
      petal([253, 242, 248], [236, 72, 153])
    ]
    const make = (initial) => {
      const near = Math.random() < 0.15
      return {
        x: rand(-40, env.w + 40),
        y: initial ? rand(-40, env.h) : rand(-80, -20),
        vx: 0,
        vy: 0,
        size: near ? rand(28, 42) : rand(12, 23),
        fall: near ? rand(70, 110) : rand(28, 65),
        rot: rand(0, TAU),
        spin: rand(-1.4, 1.4),
        flip: rand(0, TAU),
        flipSpeed: rand(1.2, 3.2),
        sway: rand(0.6, 1.6),
        phase: rand(0, TAU),
        alpha: near ? 0.45 : rand(0.6, 0.9),
        sprite: pick(tints)
      }
    }
    const petals = Array.from({ length: count(66, env) }, () => make(true))
    let gust = 0
    let nextGust = rand(6, 12)
    return {
      burst: [[249, 168, 212], [255, 228, 240], [192, 132, 252]],
      step (ctx, dt, t, pointer) {
        nextGust -= dt
        if (nextGust <= 0) {
          nextGust = rand(8, 16)
          gust = 1
        }
        gust = Math.max(0, gust - dt * 0.35)
        const wind = Math.sin(t * 0.3) * 22 + Math.sin(t * 0.11) * 14 + Math.sin(gust * Math.PI) * 120
        for (let i = 0; i < petals.length; i++) {
          const p = petals[i]
          pushFromPointer(p, pointer, 9)
          damp(p, dt)
          p.x += (wind + Math.sin(t * p.sway + p.phase) * 26 + p.vx * 20) * dt
          p.y += (p.fall + p.vy * 20) * dt
          p.rot += (p.spin + gust * 2) * dt
          p.flip += p.flipSpeed * dt
          if (p.y > env.h + 40) petals[i] = make(false)
          else if (p.x > env.w + 60) p.x = -50
          else if (p.x < -60) p.x = env.w + 50
          drawTumbling(ctx, p)
        }
      }
    }
  },

  // 森林：會閃的螢火蟲（滑鼠附近會靠過來）+ 慢慢飄落的葉子
  forest (env) {
    const colors = [[217, 249, 157], [190, 242, 100], [253, 224, 71]]
    const flies = Array.from({ length: count(44, env) }, () => ({
      x: rand(0, env.w),
      y: rand(env.h * 0.15, env.h),
      vx: 0,
      vy: 0,
      angle: rand(0, TAU),
      speed: rand(10, 28),
      phase: rand(0, TAU),
      blink: rand(0.5, 1.5),
      size: rand(24, 44),
      sprite: glow(pick(colors), 0.18)
    }))
    const leafSprites = [leaf([22, 101, 52], [74, 222, 128]), leaf([63, 98, 18], [163, 230, 53]), leaf([21, 128, 61], [134, 239, 172])]
    const makeLeaf = (initial) => ({
      x: rand(0, env.w),
      y: initial ? rand(-40, env.h) : -40,
      vx: 0,
      vy: 0,
      size: rand(14, 24),
      fall: rand(16, 34),
      rot: rand(0, TAU),
      spin: rand(-0.8, 0.8),
      flip: rand(0, TAU),
      flipSpeed: rand(0.6, 1.6),
      sway: rand(0.4, 1),
      phase: rand(0, TAU),
      alpha: rand(0.35, 0.6),
      sprite: pick(leafSprites)
    })
    const leaves = Array.from({ length: count(10, env) }, () => makeLeaf(true))
    return {
      burst: colors,
      step (ctx, dt, t, pointer) {
        for (let i = 0; i < leaves.length; i++) {
          const l = leaves[i]
          l.x += Math.sin(t * l.sway + l.phase) * 30 * dt
          l.y += l.fall * dt
          l.rot += l.spin * dt
          l.flip += l.flipSpeed * dt
          if (l.y > env.h + 40) leaves[i] = makeLeaf(false)
          drawTumbling(ctx, l)
        }
        for (const f of flies) {
          pushFromPointer(f, pointer, -2.2, 220)
          damp(f, dt, 0.96)
          f.angle += rand(-2.5, 2.5) * dt
          f.x += (Math.cos(f.angle) * f.speed + f.vx * 20) * dt
          f.y += (Math.sin(f.angle) * f.speed * 0.6 + f.vy * 20) * dt
          wrap(f, env.w, env.h)
          const on = Math.max(0, Math.sin(t * f.blink + f.phase))
          drawSprite(ctx, f.sprite, f.x, f.y, f.size * (0.6 + 0.4 * on), 0.12 + 0.88 * on * on)
        }
      }
    }
  },

  // 日落：往上飄的火光 + 偶爾一群飛鳥
  sunset (env) {
    const colors = [[253, 186, 116], [251, 146, 60], [251, 113, 133], [254, 215, 170]]
    const make = (initial) => ({
      x: rand(0, env.w),
      y: initial ? rand(0, env.h) : env.h + rand(5, 40),
      vx: 0,
      vy: 0,
      rise: rand(18, 55),
      sway: rand(0.5, 1.5),
      phase: rand(0, TAU),
      flicker: rand(4, 9),
      size: rand(10, 26),
      sprite: glow(pick(colors), 0.15)
    })
    const embers = Array.from({ length: count(72, env) }, () => make(true))
    const birds = []
    let nextFlock = rand(4, 9)
    return {
      burst: colors,
      step (ctx, dt, t, pointer) {
        for (let i = 0; i < embers.length; i++) {
          const e = embers[i]
          pushFromPointer(e, pointer, 6)
          damp(e, dt)
          e.x += (Math.sin(t * e.sway + e.phase) * 16 + e.vx * 20) * dt
          e.y += (-e.rise + e.vy * 20) * dt
          if (e.y < -30) {
            embers[i] = make(false)
            continue
          }
          // 越往上越暗
          const height = Math.max(0, Math.min(1, e.y / env.h))
          const flicker = 0.7 + 0.3 * Math.sin(t * e.flicker + e.phase)
          drawSprite(ctx, e.sprite, e.x, e.y, e.size, (0.2 + 0.75 * height) * flicker)
        }
        nextFlock -= dt
        if (nextFlock <= 0) {
          nextFlock = rand(10, 20)
          const dir = Math.random() < 0.5 ? 1 : -1
          const y = rand(env.h * 0.1, env.h * 0.4)
          const n = Math.floor(rand(3, 8))
          const speed = rand(55, 85)
          for (let k = 0; k < n; k++) {
            const row = Math.ceil(k / 2)
            const side = k % 2 ? 1 : -1
            birds.push({
              x: (dir > 0 ? -40 : env.w + 40) - dir * row * 26,
              y: y + side * row * 14,
              vx: dir * speed,
              size: rand(7, 11),
              flap: rand(0, TAU),
              flapSpeed: rand(7, 10)
            })
          }
        }
        ctx.globalAlpha = 0.55
        ctx.strokeStyle = 'rgba(254, 215, 170, 1)'
        ctx.lineWidth = 1.5
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        for (let i = birds.length - 1; i >= 0; i--) {
          const b = birds[i]
          b.x += b.vx * dt
          b.flap += b.flapSpeed * dt
          b.y += Math.sin(b.flap * 0.25) * 4 * dt
          if (b.x < -80 || b.x > env.w + 80) {
            birds.splice(i, 1)
            continue
          }
          const wing = Math.sin(b.flap) * b.size * 0.6
          ctx.beginPath()
          ctx.moveTo(b.x - b.size, b.y - wing)
          ctx.quadraticCurveTo(b.x - b.size * 0.4, b.y - wing * 0.2 - 2, b.x, b.y)
          ctx.quadraticCurveTo(b.x + b.size * 0.4, b.y - wing * 0.2 - 2, b.x + b.size, b.y - wing)
          ctx.stroke()
        }
      }
    }
  },

  // 極光：閃爍的星空、流星、往上飄的彩色光點
  aurora (env) {
    const starSprite = glow([224, 242, 254], 0.25)
    const stars = Array.from({ length: count(190, env) }, () => ({
      x: rand(0, env.w),
      y: rand(0, env.h),
      r: rand(0.5, 1.6),
      twinkle: rand(0.8, 3),
      phase: rand(0, TAU),
      drift: rand(1, 4)
    }))
    const colors = [[45, 212, 191], [167, 139, 250], [52, 211, 153]]
    const sparks = Array.from({ length: count(24, env) }, () => ({
      x: rand(0, env.w),
      y: rand(0, env.h),
      vx: 0,
      vy: 0,
      rise: rand(6, 16),
      phase: rand(0, TAU),
      size: rand(10, 22),
      sprite: glow(pick(colors), 0.2)
    }))
    const meteors = meteorShower(env, { every: [3, 8], color: [94, 234, 212] })
    return {
      burst: colors,
      step (ctx, dt, t, pointer) {
        ctx.fillStyle = '#e0f2fe'
        for (const s of stars) {
          s.x -= s.drift * s.r * dt
          if (s.x < -4) s.x = env.w + 4
          const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * s.twinkle + s.phase))
          if (s.r > 1.2) drawSprite(ctx, starSprite, s.x, s.y, s.r * 7, a)
          else {
            ctx.globalAlpha = a * 0.9
            ctx.fillRect(s.x, s.y, s.r, s.r)
          }
        }
        for (const p of sparks) {
          pushFromPointer(p, pointer, 6)
          damp(p, dt)
          p.x += (Math.sin(t * 0.4 + p.phase) * 10 + p.vx * 20) * dt
          p.y += (-p.rise + p.vy * 20) * dt
          wrap(p, env.w, env.h)
          drawSprite(ctx, p.sprite, p.x, p.y, p.size, 0.3 + 0.4 * Math.sin(t + p.phase))
        }
        meteors(ctx, dt)
      }
    }
  }
}

/* ---------------- 引擎 ---------------- */

export const startParticles = (canvas, { theme = 'default', quality = 'normal' } = {}) => {
  const ctx = canvas.getContext('2d')
  let q = QUALITY[quality] || QUALITY.normal
  let themeId = theme
  let env = { w: 0, h: 0, density: q.density }
  let dpr = 1
  let effect = null
  let raf = 0
  let last = 0
  let t = 0
  const pointer = { x: 0, y: 0, active: false }
  const sparks = []

  const build = () => {
    effect = (EFFECTS[themeId] || EFFECTS.default)(env)
  }

  const resize = () => {
    const rect = canvas.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, q.dpr)
    canvas.width = Math.max(1, Math.round(rect.width * dpr))
    canvas.height = Math.max(1, Math.round(rect.height * dpr))
    const changed = Math.abs(rect.width - env.w) > 40 || Math.abs(rect.height - env.h) > 40
    env = { w: rect.width, h: rect.height, density: q.density }
    if (!effect || changed) build()
  }

  // 點一下：噴出一圈主題色的光點
  const burst = (x, y) => {
    const colors = effect?.burst || [[255, 255, 255]]
    const n = Math.round(14 * Math.min(1.4, q.density + 0.3))
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * TAU + rand(-0.2, 0.2)
      const speed = rand(80, 260)
      sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0, max: rand(0.5, 0.9), size: rand(8, 16), sprite: glow(pick(colors), 0.25) })
    }
    if (sparks.length > 160) sparks.splice(0, sparks.length - 160)
  }

  const drawSparks = (dt) => {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life += dt
      if (s.life > s.max) {
        sparks.splice(i, 1)
        continue
      }
      const k = Math.pow(0.9, dt * 60)
      s.vx *= k
      s.vy = s.vy * k + 120 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      drawSprite(ctx, s.sprite, s.x, s.y, s.size, 1 - s.life / s.max)
    }
  }

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const elapsed = now - last
    if (elapsed < 1000 / q.fps - 2) return
    const dt = Math.min(elapsed / 1000, 0.1)
    last = now
    t += dt
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, env.w, env.h)
    effect.step(ctx, dt, t, pointer)
    drawSparks(dt)
    ctx.globalAlpha = 1
  }

  const start = () => {
    if (raf || document.hidden) return
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }

  const stop = () => {
    cancelAnimationFrame(raf)
    raf = 0
  }

  const onVisibility = () => (document.hidden ? stop() : start())
  const onMove = (event) => {
    const rect = canvas.getBoundingClientRect()
    pointer.x = event.clientX - rect.left
    pointer.y = event.clientY - rect.top
    pointer.active = event.pointerType !== 'touch'
  }
  const onLeave = () => { pointer.active = false }
  const onDown = (event) => {
    const rect = canvas.getBoundingClientRect()
    burst(event.clientX - rect.left, event.clientY - rect.top)
  }

  let resizeTimer = 0
  const observer = new ResizeObserver(() => {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(resize, 120)
  })

  resize()
  observer.observe(canvas)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('pointerdown', onDown, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)
  start()

  return {
    setTheme (id) {
      themeId = id
      sparks.length = 0
      build()
    },
    setQuality (name) {
      q = QUALITY[name] || QUALITY.normal
      env = { ...env, w: 0 }
      resize()
      build()
    },
    destroy () {
      stop()
      clearTimeout(resizeTimer)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }
}
