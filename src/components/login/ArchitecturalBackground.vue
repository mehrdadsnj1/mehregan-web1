<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

interface MeshNode {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  gold: boolean
  phase: number
}

const canvasRef = ref<HTMLCanvasElement | null>(null)
let cleanup: (() => void) | undefined

onMounted(() => {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let width = 0
  let height = 0
  let rafId = 0
  let tick = 0
  const mouse = { x: -9999, y: -9999 }
  const nodes: MeshNode[] = []
  const NODE_COUNT = 46
  const LINK_DIST = 165
  const MOUSE_DIST = 200

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = window.innerWidth
    height = window.innerHeight
    canvas!.width = width * dpr
    canvas!.height = height * dpr
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  function initNodes() {
    nodes.length = 0
    for (let i = 0; i < NODE_COUNT; i++) {
      const gold = i % 3 === 0
      nodes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: (Math.random() - 0.5) * 0.45,
        r: gold ? 2.6 : 2.1,
        gold,
        phase: Math.random() * Math.PI * 2,
      })
    }
  }

  function onMouseMove(e: MouseEvent) {
    mouse.x = e.clientX
    mouse.y = e.clientY
  }

  function onMouseLeave() {
    mouse.x = -9999
    mouse.y = -9999
  }

  function onResize() {
    resize()
    initNodes()
    if (prefersReducedMotion) drawFrame()
  }

  function drawFrame() {
    tick += 0.015
    ctx!.clearRect(0, 0, width, height)

    // Subtle architectural drafting arcs
    ctx!.save()
    ctx!.strokeStyle = 'rgba(184, 150, 88, 0.16)'
    ctx!.lineWidth = 1
    ctx!.beginPath()
    ctx!.arc(width * 0.18, height * 0.25, 130 + Math.sin(tick * 0.7) * 8, 0, Math.PI * 1.35)
    ctx!.stroke()

    ctx!.strokeStyle = 'rgba(72, 104, 77, 0.14)'
    ctx!.beginPath()
    ctx!.arc(width * 0.84, height * 0.76, 160 + Math.cos(tick * 0.6) * 10, Math.PI * 0.4, Math.PI * 1.75)
    ctx!.stroke()
    ctx!.restore()

    // Update & draw structural links
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i]!
      if (!prefersReducedMotion) {
        a.x += a.vx
        a.y += a.vy
        if (a.x < 0 || a.x > width) a.vx *= -1
        if (a.y < 0 || a.y > height) a.vy *= -1

        const dxm = mouse.x - a.x
        const dym = mouse.y - a.y
        const distM = Math.hypot(dxm, dym)
        if (distM > 10 && distM < MOUSE_DIST) {
          a.x += (dxm / distM) * 0.25
          a.y += (dym / distM) * 0.25
        }
      }

      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j]!
        const dist = Math.hypot(a.x - b.x, a.y - b.y)
        if (dist < LINK_DIST) {
          const alpha = (1 - dist / LINK_DIST) * 0.24
          ctx!.strokeStyle =
            a.gold || b.gold ? `rgba(184, 150, 88, ${alpha})` : `rgba(72, 104, 77, ${alpha})`
          ctx!.lineWidth = 1
          ctx!.beginPath()
          ctx!.moveTo(a.x, a.y)
          ctx!.lineTo(b.x, b.y)
          ctx!.stroke()
        }
      }

      const distMouse = Math.hypot(mouse.x - a.x, mouse.y - a.y)
      if (distMouse < MOUSE_DIST) {
        const alpha = (1 - distMouse / MOUSE_DIST) * 0.38
        ctx!.strokeStyle = `rgba(72, 104, 77, ${alpha})`
        ctx!.lineWidth = 1.1
        ctx!.beginPath()
        ctx!.moveTo(a.x, a.y)
        ctx!.lineTo(mouse.x, mouse.y)
        ctx!.stroke()
      }
    }

    // Draw nodes
    for (const n of nodes) {
      const pulse = 0.65 + 0.35 * Math.sin(tick * 1.4 + n.phase)
      ctx!.fillStyle = n.gold
        ? `rgba(184, 150, 88, ${0.55 * pulse})`
        : `rgba(72, 104, 77, ${0.5 * pulse})`
      ctx!.beginPath()
      ctx!.arc(n.x, n.y, n.r, 0, Math.PI * 2)
      ctx!.fill()
    }

    if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(drawFrame)
    }
  }

  window.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mouseleave', onMouseLeave)
  window.addEventListener('resize', onResize)

  resize()
  initNodes()
  drawFrame()

  cleanup = () => {
    window.cancelAnimationFrame(rafId)
    window.removeEventListener('mousemove', onMouseMove)
    window.removeEventListener('mouseleave', onMouseLeave)
    window.removeEventListener('resize', onResize)
  }
})

onBeforeUnmount(() => cleanup?.())
</script>

<template>
  <div aria-hidden="true" class="bg-drafting-grid pointer-events-none fixed inset-0 z-0 overflow-hidden">
    <div class="orb-ivy absolute -right-24 -top-32 h-[520px] w-[520px] rounded-full bg-primary/15 blur-3xl" />
    <div class="orb-gold absolute -bottom-36 -left-24 h-[560px] w-[560px] rounded-full bg-accent/20 blur-3xl" />
    <div class="orb-ivy absolute left-1/4 top-1/3 h-[360px] w-[360px] rounded-full bg-surface/80 blur-3xl" />
    <canvas id="architectural-canvas" ref="canvasRef" class="absolute inset-0 h-full w-full" />
  </div>
</template>

<style scoped>
@keyframes driftSlow {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(-40px, 28px, 0) scale(1.08);
  }
}
@keyframes driftReverse {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(36px, -32px, 0) scale(1.06);
  }
}
.bg-drafting-grid {
  background-image:
    linear-gradient(to right, rgba(72, 104, 77, 0.06) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(72, 104, 77, 0.06) 1px, transparent 1px);
  background-size: 48px 48px;
}
.orb-ivy {
  animation: driftSlow 16s ease-in-out infinite;
}
.orb-gold {
  animation: driftReverse 20s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .orb-ivy,
  .orb-gold {
    animation: none;
  }
}
</style>
