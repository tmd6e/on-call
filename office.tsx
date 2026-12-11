"use client"

import React, { useEffect, useLayoutEffect, useRef, useState } from "react"
import * as T from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import "./office.css"

type Node = T.Object3D
type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void
type Station = { id: string; label: string; at: T.Vector3; radius: number }
type Pos = { x: number; z: number; yaw: number }
type Action = (id: string) => void
type Vec = [number, number, number]
const PI = Math.PI
const clamp = T.MathUtils.clamp
const links: Record<string, string> = {
  overview: "Your computer",
  ide: "Open IDE",
  code: "GitHub",
  board: "Trello",
  incidents: "Incident hotline",
  pager: "On call",
  chat: "Team chat",
  logs: "Service logs",
  deploys: "Deployments",
  sql: "Database",
  store: "Storefront",
  career: "Manager’s desk",
  goals: "Shift objectives",
}
const navy = "#263348",
  ink = "#252435",
  paper = "#fff9e8",
  ivory = "#e3dbbb",
  oak = "#bc7e50",
  aqua = "#1ba8aa",
  yellow = "#ffd43d",
  red = "#ef463e"
const palette = ["#f69f4a", "#7299ed", "#f85b65", "#56bbaa", "#b08adb", "#f8cf51", "#5fbc68", "#64b5ca"]

/** Build one low-poly diorama. Static shapes are packed into a handful of
 * instanced draws. Moving heads, hands and players keep local transforms. */
function room(
  canvas: HTMLCanvasElement,
  live: React.RefObject<any>,
  preview: boolean,
  action: Action,
  hint: (s: string) => void,
  failed: () => void,
) {
  const internship = !preview && !!live.current.state?.journal
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.setClearColor("#aeced6")
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(64, 1, 0.035, 52)
  camera.rotation.order = "YXZ"
  scene.fog = new T.Fog("#d8e6e0", 8, 30)
  const hemi = new T.HemisphereLight("#fffcf0", "#c4b8bf", 1.9)
  const sun = new T.DirectionalLight("#fff2d0", 1.75)
  sun.position.set(-6, 10, 6)
  const rim = new T.DirectionalLight("#c6eafa", 0.7)
  rim.position.set(3, 4, -6)
  scene.add(hemi, sun, rim)
  const assets = new Set<{ dispose: () => void }>()
  function keep<A extends { dispose: () => void }>(obj: A) {
    assets.add(obj)
    return obj
  }
  const cube = keep(new T.BoxGeometry()),
    soft = keep(new RoundedBoxGeometry(1, 1, 1, 1, 0.11))
  const drum = keep(new T.CylinderGeometry(0.5, 0.5, 1, 10)),
    ball = keep(new T.SphereGeometry(0.5, 12, 8))
  const leaf = keep(new T.IcosahedronGeometry(0.5, 0)),
    plane = keep(new T.PlaneGeometry())
  const matte = keep(new T.MeshLambertMaterial()),
    bright = keep(new T.MeshBasicMaterial())
  const staticSet = new T.Group()
  scene.add(staticSet)
  const rects: number[][] = [],
    stations: Station[] = [],
    actors: ((t: number) => void)[] = []
  const group = (parent: Node, x = 0, y = 0, z = 0, yaw = 0) => {
    const g = new T.Group()
    g.position.set(x, y, z)
    g.rotation.y = yaw
    parent.add(g)
    return g
  }
  function shape(
    parent: Node,
    geo: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    lit = true,
  ) {
    const mesh = new T.Mesh(geo, lit ? matte : bright)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.userData.tint = color
    parent.add(mesh)
    return mesh
  }
  const box = (
    p: Node,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    rounded = false,
  ) => shape(p, rounded ? soft : cube, x, y, z, w, h, d, c)
  const cyl = (p: Node, x: number, y: number, z: number, w: number, h: number, d: number, c: string) =>
    shape(p, drum, x, y, z, w, h, d, c)
  const orb = (p: Node, x: number, y: number, z: number, w: number, h: number, d: number, c: string) =>
    shape(p, ball, x, y, z, w, h, d, c)
  function stick(p: Node, a: Vec, b: Vec, width: number, color: string) {
    const v = new T.Vector3(...a),
      end = new T.Vector3(...b),
      center = v.clone().lerp(end, 0.5)
    const m = cyl(p, center.x, center.y, center.z, width, v.distanceTo(end), width, color)
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(v).normalize())
    return m
  }
  function pack(root: Node) {
    root.updateWorldMatrix(true, true)
    const inverse = root.matrixWorld.clone().invert()
    const buckets = new Map<string, T.Mesh[]>()
    root.traverse((m) => {
      if (!(m instanceof T.Mesh) || !m.userData.tint) return
      const key = m.geometry.uuid + (m.material === bright ? "b" : "m")
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key)!.push(m)
    })
    for (const list of buckets.values()) {
      const batch = keep(new T.InstancedMesh(list[0].geometry, list[0].material, list.length))
      list.forEach((m, i) => {
        batch.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inverse, m.matrixWorld))
        batch.setColorAt(i, new T.Color(m.userData.tint))
        m.removeFromParent()
      })
      root.add(batch)
    }
  }
  function art(width: number, height: number, paint: Paint) {
    const c = document.createElement("canvas")
    c.width = width
    c.height = height
    paint(c.getContext("2d")!, width, height)
    const texture = keep(new T.CanvasTexture(c))
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    return texture
  }
  const panels = new Map<T.Texture, T.MeshBasicMaterial>()
  function panel(p: Node, t: T.Texture, x: number, y: number, z: number, w: number, h: number, yaw = 0) {
    if (!panels.has(t))
      panels.set(t, keep(new T.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.05 })))
    const mesh = new T.Mesh(plane, panels.get(t))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, 1)
    mesh.rotation.y = yaw
    p.add(mesh)
    return mesh
  }
  function lettering(txt: string, bg = navy, col = paper, w = 640, h = 112) {
    return art(w, h, (c, w, h) => {
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      c.fillStyle = col
      c.textAlign = "center"
      c.textBaseline = "middle"
      c.font = "900 " + Math.min(h * 0.62, w / (txt.length * 0.63)) + "px Arial"
      c.fillText(txt, w / 2, h * 0.535, w * 0.93)
    })
  }
  const shadow = art(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, "#1b142f73")
    g.addColorStop(0.5, "#1b142f4a")
    g.addColorStop(1, "#1b142f00")
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  function shade(p: Node, x: number, z: number, w: number, d: number, y = 0.009) {
    const s = panel(p, shadow, x, y, z, w, d)
    s.rotation.x = -PI / 2
    s.material.depthWrite = false
    return s
  }
  function block(x: number, z: number, w: number, d: number) {
    rects.push([x - w / 2 - 0.27, x + w / 2 + 0.27, z - d / 2 - 0.27, z + d / 2 + 0.27])
  }
  function add(id: string, x: number, y: number, z: number, radius = 2.9, label = links[id]) {
    stations.push({ id, label, at: new T.Vector3(x, y, z), radius })
  }

  // Acoustic ceiling, patterned carpet, tall ribbon windows and a tiny skyline.
  const floorTex = art(256, 256, (c, w, h) => {
    c.fillStyle = "#718999"
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 4; i++) {
      c.save()
      c.translate((i % 2) * 128 + 64, Math.floor(i / 2) * 128 + 64)
      if (i === 1 || i === 2) c.rotate(PI / 2)
      for (let j = -64; j < 64; j += 3) {
        c.fillStyle = j % 2 ? "#8095a4" : "#697f90"
        c.fillRect(j, -64, 1, 128)
      }
      c.restore()
    }
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = i % 2 ? "#ffffff22" : "#00000021"
      c.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1)
    }
  })
  floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping
  floorTex.repeat.set(9, 8)
  const carpet = new T.Mesh(plane, keep(new T.MeshLambertMaterial({ map: floorTex })))
  carpet.rotation.x = -PI / 2
  carpet.scale.set(18, 16, 1)
  staticSet.add(carpet)
  box(staticSet, 0, 3.78, 0, 18.1, 0.2, 16.1, "#ece9d9")
  for (let i = -9; i <= 9; i++) box(staticSet, i, 3.671, 0, 0.021, 0.016, 16, "#a3a89e")
  for (let i = -8; i <= 8; i++) box(staticSet, 0, 3.671, i, 18, 0.016, 0.021, "#a3a89e")
  for (const x of [-7, -3, 1, 5])
    for (const z of [-6, -2, 2, 6]) {
      box(staticSet, x, 3.64, z, 2.13, 0.065, 0.82, "#8e9999")
      shape(staticSet, cube, x, 3.603, z, 2.02, 0.022, 0.727, "#ffffee", false)
      box(staticSet, x, 3.587, z, 2.03, 0.015, 0.025, "#c2cdc5")
    }
  function wall(x: number, z: number, yaw: number, w: number) {
    const p = group(staticSet, x, 0, z, yaw)
    box(p, 0, 1.9, -0.09, w, 3.82, 0.18, "#e8e2c9")
    box(p, 0, 0.53, 0.003, w, 1.06, 0.022, "#8ab2ab")
    box(p, 0, 1.05, 0.025, w, 0.08, 0.05, "#567d79")
    box(p, 0, 0.09, 0.034, w, 0.18, 0.07, "#465568")
    box(p, 0, 3.5, 0.023, w, 0.14, 0.046, "#babaa3")
    return p
  }
  const back = wall(0, -8, 0, 18),
    left = wall(-9, 0, PI / 2, 16),
    right = wall(9, 0, -PI / 2, 16),
    front = wall(0, 8, PI, 18)
  const skyline = art(1024, 256, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, "#76cee9")
    sky.addColorStop(0.8, "#f9f1c9")
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)
    for (const [x, y] of [
      [80, 44],
      [340, 55],
      [770, 34],
      [890, 75],
    ]) {
      c.fillStyle = "#f9fbec"
      c.fillRect(x, y, 130, 16)
      c.fillRect(x + 29, y - 14, 58, 17)
      c.fillRect(x + 52, y - 21, 36, 11)
    }
    for (let l = 0; l < 2; l++)
      for (let x = 0; x < w; x += 62) {
        const y = 54 + l * 60 + Math.round(Math.random() * 94)
        c.fillStyle = l ? "#6f9bac" : "#a0c4ce"
        c.fillRect(x, y, 70, h - y)
        c.fillStyle = l ? "#4d839a" : "#88adbf"
        c.fillRect(x, y, 12, h - y)
        for (let j = y + 10; j < h; j += 14)
          for (let a = x + 18; a < x + 60; a += 12) {
            c.fillStyle = Math.random() < 0.6 ? "#cde1d8" : "#7394a2"
            c.fillRect(a, j, 7, 7)
          }
      }
  })
  function windowBand(p: Node, x: number, width: number) {
    box(p, x, 2.11, 0.04, width + 0.2, 2.38, 0.11, "#446778")
    panel(p, skyline, x, 2.11, 0.103, width, 2.2)
    for (let i = 1; i < 4; i++)
      box(p, x - width / 2 + (i * width) / 4, 2.11, 0.13, 0.065, 2.22, 0.08, "#426170")
    box(p, x, 1.04, 0.24, width + 0.32, 0.095, 0.38, ivory)
    for (let i = 0; i < 4; i++)
      box(p, x, 3.18 - i * 0.095, 0.2, width + 0.09, 0.07, 0.105, "#e4e4ce").rotation.x = -0.37
  }
  windowBand(left, -3.8, 6.5)
  windowBand(left, 3.75, 6.6)
  windowBand(back, -5.54, 5.45)
  windowBand(back, 5.54, 5.45)
  function poster(p: Node, x: number, y: number, top: string, bottom: string, bg: string, fg: string) {
    const t = art(384, 480, (c, w, h) => {
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      c.fillStyle = fg
      c.textAlign = "center"
      c.font = "900 56px Arial"
      c.fillText(top, w / 2, 82, w - 38)
      c.beginPath()
      c.arc(192, 226, 102, 0, 2 * PI)
      c.fill()
      c.fillStyle = bg
      c.fillRect(137, 190, 22, 40)
      c.fillRect(227, 190, 22, 40)
      c.fillRect(145, 268, 94, 12)
      c.fillStyle = fg
      c.font = "900 39px Arial"
      c.fillText(bottom, w / 2, 392, w - 24)
      c.font = "bold 16px monospace"
      c.fillText("PEOPLE & CULTURE  •  HR", w / 2, 450)
    })
    box(p, x, y, 0.043, 1.53, 1.9, 0.078, navy)
    panel(p, t, x, y, 0.087, 1.44, 1.81)
  }
  poster(right, 3.4, 2.25, "TEAMWORK", "BLAME FASTER.", yellow, navy)
  poster(right, -4.35, 2.25, "HANG IN", "UNTIL FRIDAY.", navy, "#70edc4")
  poster(front, 5.2, 2.1, "BE KIND", "REPLY ALL.", red, paper)
  poster(front, -5.1, 2.1, "HUSTLE", "AT 1× SPEED.", yellow, navy)
  const badge = art(384, 384, (c, w, h) => {
    c.fillStyle = "#f4f3dc"
    c.beginPath()
    c.arc(192, 192, 190, 0, PI * 2)
    c.fill()
    for (let i = 0; i < 12; i++) {
      c.save()
      c.translate(192, 192)
      c.rotate((i * PI) / 6)
      c.fillStyle = navy
      c.fillRect(-6, -176, 12, 27)
      c.restore()
    }
    c.strokeStyle = navy
    c.lineWidth = 14
    c.beginPath()
    c.moveTo(246, 271)
    c.lineTo(192, 192)
    c.lineTo(192, 53)
    c.stroke()
    c.fillStyle = red
    c.fillRect(184, 175, 16, 85)
  })
  cyl(right, 0, 2.73, 0.13, 0.83, 0.12, 0.83, navy).rotation.x = PI / 2
  panel(right, badge, 0, 2.73, 0.196, 0.766, 0.766)

  // Quota board is the visual anchor straight down the main aisle.
  const quota = group(back, 0, 0, 0.08)
  box(quota, 0, 2.14, 0, 4.43, 2.44, 0.12, navy)
  box(quota, 0, 2.14, 0.078, 4.27, 2.28, 0.05, "#27474d")
  const company = live.current.state?.company?.name || "Corporate HQ"
  panel(quota, lettering(company.toUpperCase(), yellow, navy), 0, 3.01, 0.12, 4.22, 0.48)
  panel(
    quota,
    lettering(internship ? "FIRST WEEK" : "SHIFT QUOTA", "#27474d", paper),
    0,
    2.38,
    0.119,
    3.96,
    0.66,
  )
  const bulbs: T.MeshBasicMaterial[] = []
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.78
    box(quota, x, 1.67, 0.12, 0.71, 0.57, 0.05, "#152f36")
    const material = keep(new T.MeshBasicMaterial({ color: 0x6f8f91 }))
    bulbs.push(material)
    const lamp = new T.Mesh(cube, material)
    lamp.position.set(x, 1.67, 0.158)
    lamp.scale.set(0.61, 0.45, 0.045)
    quota.add(lamp)
    if (internship) {
      panel(
        quota,
        lettering(["MON", "TUE", "WED", "THU", "FRI"][i], "transparent", "#122b36", 180, 88),
        x,
        1.67,
        0.183,
        0.55,
        0.29,
      )
    }
  }
  panel(
    quota,
    lettering(
      internship ? "ONBOARDING   /   FIVE WORKDAYS" : "SALES  /  TASKS  /  CODE  /  RESCUE  /  REPORT",
      "#27474d",
      "#cae2d6",
      1024,
      76,
    ),
    0,
    1.2,
    0.124,
    4,
    0.25,
  )
  add("goals", 0, 2, -7.8, 3.6, internship ? "First-week guide" : links.goals)
  function plant(x: number, z: number, size = 1) {
    const p = group(staticSet, x, 0, z)
    p.scale.setScalar(size)
    shade(p, 0, 0, 1.4, 1.1)
    cyl(p, 0, 0.26, 0, 0.62, 0.51, 0.62, "#c56445")
    cyl(p, 0, 0.49, 0, 0.68, 0.13, 0.68, "#e2875b")
    cyl(p, 0, 0.56, 0, 0.59, 0.026, 0.59, "#573d36")
    for (let i = 0; i < 10; i++) {
      const theta = i * 2.4,
        h = 0.76 + (i % 4) * 0.17,
        a = Math.sin(theta),
        b = Math.cos(theta)
      stick(p, [0, 0.49, 0], [a * 0.26, h + 0.08, b * 0.26], 0.035, "#46754a")
      const blade = shape(
        p,
        leaf,
        a * 0.3,
        h + 0.19,
        b * 0.3,
        0.36,
        0.85,
        0.33,
        ["#3d8857", "#65a149", "#9cbb4a"][i % 3],
      )
      blade.rotation.z = -a * 0.83
      blade.rotation.x = b * 0.83
    }
    block(x, z, 0.65 * size, 0.65 * size)
  }
  for (const [x, z, s] of [
    [-8.1, -7, 1.35],
    [8, -7, 1.26],
    [-8, 3.3, 1.24],
    [7.96, 5.8, 1.15],
    [-1.93, -6.87, 0.87],
    [1.93, -6.87, 0.87],
    [-3.45, 6.95, 1.27],
  ])
    plant(x, z, s)

  // Workstations. The CRTs, cork boards and phones are real interaction targets.
  function desk(p: Node, w: number, d: number) {
    shade(p, 0, 0, w * 1.36, d * 1.82)
    box(p, 0, 0.78, 0, w, 0.116, d, "#d6a86f", true)
    box(p, 0, 0.704, 0, w - 0.05, 0.065, d - 0.05, "#79553e")
    for (const k of [-1, 1]) box(p, k * (w / 2 - 0.155), 0.35, 0, 0.15, 0.7, d - 0.19, "#617480")
    box(p, -w * 0.31, 0.358, 0, w * 0.257, 0.68, d - 0.13, "#c4c4aa")
    for (const y of [0.17, 0.48]) {
      box(p, -w * 0.31, y, d / 2 - 0.04, w * 0.24, 0.27, 0.04, "#d9d6b8")
      box(p, -w * 0.31, y + 0.064, d / 2 - 0.012, w * 0.087, 0.037, 0.035, "#626c66")
    }
  }
  function mug(p: Node, x: number, z: number, col: string, y = 0.846) {
    shade(p, x, z, 0.44, 0.365, y + 0.001)
    cyl(p, x, y + 0.105, z, 0.196, 0.21, 0.196, col)
    cyl(p, x, y + 0.212, z, 0.17, 0.007, 0.17, "#4d3126")
    for (const h of [0.04, 0.174]) box(p, x + 0.132, y + h, z, 0.11, 0.032, 0.043, col)
    box(p, x + 0.18, y + 0.11, z, 0.03, 0.156, 0.043, col)
  }
  function stack(p: Node, x: number, z: number, count = 3) {
    for (let i = 0; i < count; i++) {
      const pack = group(p, x, 0.857 + 0.048 * i, z, ((i % 3) - 0.88) * 0.084)
      box(pack, 0, 0, 0, 0.35, 0.045, 0.5, paper)
      box(pack, 0, 0.022, 0, 0.37, 0.009, 0.52, ["#e7ac58", "#a4cfcd", "#e5d8bc"][i % 3])
      box(pack, -0.06, 0.03, -0.1, 0.18, 0.012, 0.04, navy)
    }
  }
  function keyboard(p: Node, x: number, z: number) {
    const k = group(p, x, 0.865, z)
    k.rotation.x = 0.075
    box(k, 0, 0, 0, 0.814, 0.059, 0.284, ivory, true)
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 11; i++) {
        if (row === 3 && i >= 3 && i <= 7) continue
        box(
          k,
          (i - 5) * 0.069,
          0.04,
          (row - 1.5) * 0.058,
          0.059,
          0.03,
          0.045,
          i === 10 || (row === 0 && i === 0) ? "#9eaa9d" : paper,
        )
      }
    box(k, 0, 0.04, 0.086, 0.33, 0.03, 0.044, paper)
    box(k, 0.55, -0.017, 0.016, 0.24, 0.018, 0.267, "#45666a")
    orb(k, 0.59, 0.026, 0.037, 0.124, 0.091, 0.183, ivory)
  }
  // The center CRT stays outside the room's static batch. Its actual glass
  // becomes the desktop viewport, then returns to the same spot on the desk.
  let cabinet!: T.Group, glass!: T.Mesh
  function monitor(p: Node, x: number, z: number, id: string, angle = 0) {
    const m = group(p, x, 0.84, z, angle)
    shade(m, 0, 0, 1.41, 0.92, 0.005)
    box(m, 0, 0.078, 0, 0.765, 0.156, 0.54, "#cfc6a7", true)
    box(m, 0, 0.477, -0.086, 0.832, 0.61, 0.53, "#c6bda1", true)
    box(m, 0, 0.49, 0.188, 0.976, 0.746, 0.252, "#e3d8b9", true)
    box(m, 0, 0.52, 0.315, 0.818, 0.564, 0.035, "#575a51", true)
    box(m, -0.295, 0.18, 0.315, 0.163, 0.034, 0.013, "#918b7a")
    box(m, 0.366, 0.18, 0.32, 0.074, 0.048, 0.022, "#91bd79")
    for (let i = -4; i <= 4; i++) box(m, i * 0.061, 0.533, -0.356, 0.032, 0.208, 0.01, "#7a766b")
    const tex = art(512, 336, (c, w, h) => {
      const bg = id === "incidents" ? "#782d40" : id === "overview" ? "#155a77" : "#172943"
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      c.fillStyle = "#eae4ce"
      c.fillRect(0, 0, w, 39)
      c.font = "bold 21px monospace"
      c.fillStyle = "#2b3c52"
      c.fillText("WORK OS  /  " + id.toUpperCase(), 14, 27)
      c.fillStyle = "#fcf8df"
      c.fillRect(458, 6, 28, 26)
      c.fillStyle = red
      c.fillRect(464, 12, 16, 14)
      c.fillStyle = "#8ee0ba"
      c.font = "bold 32px monospace"
      c.fillText("> _", 30, 111)
      c.fillStyle = paper
      c.font = "900 55px Arial"
      c.fillText(id === "overview" ? "MY DESKTOP" : links[id].toUpperCase(), 30, 190, w - 60)
      c.fillStyle = yellow
      c.fillRect(32, 229, w - 64, 6)
      c.font = "bold 25px monospace"
      c.fillStyle = paper
      c.fillText("READY  •  SIGNED IN", 32, 291)
    })
    const display = panel(m, tex, 0, 0.52, 0.336, 0.77, 0.517)
    for (let i = 0; i < 2; i++)
      box(m, 0.44, 0.621 - i * 0.16, 0.332, 0.124, 0.125, 0.011, i ? yellow : "#ef9269").rotation.z =
        (i - 0.5) * 0.23
    if (id === "overview") {
      cabinet = m
      glass = display
      scene.attach(cabinet)
      pack(cabinet)
    }
    return m
  }
  function divider(p: Node, x: number, z: number, w: number, angle = 0) {
    const b = group(p, x, 0, z, angle)
    box(b, 0, 0.685, 0, w, 1.37, 0.1, "#476574")
    box(b, 0, 0.73, 0.006, w - 0.08, 1.18, 0.107, "#729496")
    box(b, 0, 1.39, 0, w + 0.04, 0.06, 0.135, "#b0b8a3")
    for (let i = 0; i < 4; i++) {
      box(
        b,
        w * 0.31 - i * 0.18,
        1.18 + (i % 2) * 0.033,
        0.069,
        0.148,
        0.164,
        0.015,
        [yellow, paper, "#eca2af", "#afe4da"][i],
      ).rotation.z = 0.15 * (i - 1)
    }
  }
  function station(x: number, z: number, id: string, accent: string, reverse = false) {
    const p = group(staticSet, x, 0, z, reverse ? PI : 0),
      f = reverse ? -1 : 1
    divider(p, 0, -0.647, 2.82)
    divider(p, -1.36, 0.098, 1.47, PI / 2)
    desk(p, 2.61, 1.21)
    monitor(p, -0.08, -0.2, id)
    keyboard(p, -0.1, 0.381)
    mug(p, 0.83, 0.29, accent)
    if (id === "overview") {
      // The developer laptop sits to the left of the general-purpose desktop.
      const laptop = group(p, -0.916, 0.846, 0.124, 0.305)
      shade(laptop, 0, 0, 0.9, 0.692, 0.002)
      box(laptop, 0, 0.025, 0, 0.66, 0.047, 0.44, "#8799ac", true)
      box(laptop, 0, 0.051, 0.136, 0.19, 0.006, 0.098, "#62768a", true)
      for (let i = 0; i < 4; i++) box(laptop, 0, 0.052, -0.136 + i * 0.052, 0.565, 0.014, 0.04, navy)
      const lid = group(laptop, 0, 0.049, -0.197)
      lid.rotation.x = -0.19
      box(lid, 0, 0.226, 0, 0.672, 0.46, 0.045, "#243143", true)
      const screen = art(512, 322, (c, w, h) => {
        c.fillStyle = "#10182a"
        c.fillRect(0, 0, w, h)
        c.fillStyle = "#8ce7cf"
        c.font = "bold 87px monospace"
        c.fillText("</>", 32, 139)
        c.fillStyle = paper
        c.font = "900 112px Arial"
        c.fillText("IDE", 226, 147)
        for (const [i, color] of ["#b394f4", "#8bcffa", "#97d48b"].entries()) {
          c.fillStyle = color
          c.fillRect(38 + i * 45, 191 + i * 33, [307, 350, 175][i], 15)
        }
      })
      panel(lid, screen, 0, 0.226, 0.024, 0.616, 0.391)
      add("ide", x - 0.98, 1.126, z - 0.087, internship ? 5.6 : 3.48)
    } else stack(p, -0.958, -0.103, 2 + (id.length % 4))
    box(p, 0.96, 1.13, -0.428, 0.53, 0.51, 0.21, "#e5dabe")
    for (let i = 0; i < 3; i++)
      box(p, 0.787 + i * 0.15, 1.158, -0.31, 0.115, 0.409, 0.09, [navy, accent, "#6ca3b5"][i])
    panel(p, lettering(links[id].toUpperCase(), accent, ink), 0, 0.586, 0.62, 1.245, 0.189)
    block(x, z, 2.8, 1.37)
    add(id, x, 1.36, z + f * 0.2, internship && id === "overview" ? 5.25 : 2.9)
  }
  station(0, 2.32, "overview", yellow)
  station(-3.21, -4.78, "code", "#a2efc3")
  station(-6.26, -4.78, "sql", "#79c7e9")
  station(3.21, -4.78, "deploys", "#ffc95f")
  station(6.26, -4.78, "logs", "#e59af0")
  station(-4.33, 0.29, "store", "#ffad83")

  // People deliberately have oversize, nearly expressionless heads. A tiny
  // collection of independent blinks, glances and keystrokes keeps them alive.
  function person(
    x: number,
    z: number,
    yaw: number,
    style: number,
    seated = false,
    remote = false,
    mentor = false,
  ) {
    const body = group(scene, x, 0, z, yaw),
      human = group(body, 0, seated ? -0.27 : 0, 0)
    const skin = mentor
      ? "#ad684b"
      : ["#f0ae7b", "#9a5b42", "#f8c591", "#c3784e", "#c28668", "#edb784"][style % 6]
    const hair = mentor
      ? "#241928"
      : ["#5a321f", "#30202a", "#786259", "#301e25", "#8b4c2c", "#a1602a"][style % 6]
    const shirt = mentor
      ? "#108e89"
      : remote
        ? palette[style % palette.length]
        : ["#fff8df", "#ff885a", "#344366", "#83d3cf", "#f1c05e", "#8d96d6"][style % 6]
    const tie = ["#eb5647", "#ffcb4c", "#e84936", "#394d81", "#2b766c", "#ffd675"][style % 6]
    const shadowMesh = shade(body, 0, 0, 1.45, 0.95)
    function limb(side: number) {
      const hip: Vec = [side * 0.151, 0.79, 0],
        knee: Vec = [side * 0.177, seated ? 0.78 : 0.415, seated ? 0.38 : 0],
        ankle: Vec = [side * 0.19, seated ? 0.379 : 0.122, seated ? 0.38 : 0]
      stick(human, hip, knee, 0.252, navy)
      stick(human, knee, ankle, 0.233, navy)
      box(human, ankle[0], ankle[1] - 0.025, ankle[2] + 0.054, 0.249, 0.17, 0.37, ink, true)
      const shoulder: Vec = [side * 0.315, 1.275, 0],
        elbow: Vec = [side * 0.396, seated ? 1.14 : 0.982, seated ? 0.27 : 0.026]
      if (mentor && side === 1) {
        stick(human, shoulder, [0.59, 1.225, 0.105], 0.213, shirt)
        orb(human, ...shoulder, 0.225, 0.23, 0.235, shirt)
        orb(human, 0.59, 1.225, 0.105, 0.207, 0.209, 0.213, shirt)
        return
      }
      const wrist: Vec = [side * 0.274, seated ? 1.178 : 0.815, seated ? 0.638 : 0.161]
      stick(human, shoulder, elbow, 0.212, shirt)
      orb(human, ...shoulder, 0.225, 0.23, 0.235, shirt)
      stick(human, elbow, wrist, 0.155, style === 2 ? shirt : skin)
      orb(human, ...elbow, 0.209, 0.204, 0.211, shirt)
      orb(human, ...wrist, 0.196, 0.193, 0.22, skin)
    }
    limb(-1)
    limb(1)
    box(human, 0, 0.818, 0, 0.588, 0.23, 0.343, navy, true)
    box(human, 0, 0.91, 0, 0.621, 0.074, 0.374, "#553e35", true)
    box(human, 0, 0.914, 0.205, 0.115, 0.079, 0.029, "#ffcd68")
    box(human, 0, 1.158, 0, 0.637, 0.511, 0.4, shirt, true)
    cyl(human, 0, 1.437, 0, 0.253, 0.2, 0.259, skin)
    for (const s of [-1, 1]) {
      box(human, s * 0.095, 1.336, 0.228, 0.155, 0.134, 0.048, paper).rotation.z = s * 0.42
      if (style === 2) box(human, s * 0.169, 1.19, 0.219, 0.071, 0.37, 0.031, "#506486").rotation.z = -s * 0.4
    }
    if (mentor) {
      for (const s of [-1, 1]) stick(human, [s * 0.151, 1.385, 0.234], [0, 1.138, 0.255], 0.028, yellow)
      box(human, 0, 1.076, 0.253, 0.192, 0.149, 0.022, paper, true)
      box(human, 0, 1.123, 0.271, 0.193, 0.036, 0.016, navy)
      box(human, -0.049, 1.061, 0.271, 0.048, 0.059, 0.015, aqua)
      box(human, 0.036, 1.071, 0.271, 0.07, 0.017, 0.015, navy)
    } else {
      box(human, 0, 1.175, 0.234, 0.088, 0.373, 0.046, tie).rotation.z = -0.055
      box(human, 0, 1.329, 0.244, 0.114, 0.106, 0.068, tie, true)
      box(human, -0.214, 1.146, 0.22, 0.155, 0.155, 0.022, paper)
      box(human, -0.214, 1.197, 0.238, 0.165, 0.04, 0.02, "#308c9d")
      box(human, -0.245, 1.134, 0.238, 0.052, 0.06, 0.015, navy)
      box(human, -0.178, 1.14, 0.238, 0.051, 0.016, 0.015, "#637285")
    }
    pack(human)
    // Pack the forearm separately so the pivot stays at the elbow.
    if (mentor) {
      const wave = group(human, 0.59, 1.225, 0.105)
      cyl(wave, 0, 0.096, 0, 0.186, 0.192, 0.186, shirt)
      cyl(wave, 0, 0.255, 0, 0.143, 0.21, 0.143, skin)
      cyl(wave, 0, 0.315, 0, 0.152, 0.035, 0.152, yellow)
      box(wave, 0, 0.442, 0, 0.185, 0.204, 0.126, skin, true)
      for (let i = 0; i < 4; i++)
        box(wave, (i - 1.5) * 0.047, 0.543, 0, 0.042, 0.13 - Math.abs(i - 1.5) * 0.024, 0.082, skin, true)
      box(wave, -0.101, 0.458, 0, 0.068, 0.146, 0.079, skin, true).rotation.z = 0.58
      pack(wave)
      actors.push((t) => {
        wave.rotation.z = -0.365 + 0.295 * Math.sin(t * 7.5) * (0.6 + 0.4 * Math.cos(t * 1.64))
        wave.rotation.x = 0.16 + 0.052 * Math.cos(t * 3.75)
      })
    }
    const head = group(human, 0, 1.735, 0.031),
      bald = style % 6 === 2,
      bob = style % 6 === 1
    if (bob) {
      orb(head, 0, 0.07, -0.115, 0.933, 0.85, 0.852, hair)
      for (let i = 0; i < 9; i++) {
        const a = (PI * i) / 8
        orb(head, 0.399 * Math.cos(a), 0.357 * Math.sin(a) + 0.02, -0.066, 0.302, 0.336, 0.452, hair)
      }
    }
    box(head, 0, 0.018, 0, 0.727, 0.687, 0.613, skin, true)
    if (!bald && !bob) {
      box(head, 0, 0.296, -0.02, 0.766, 0.205, 0.661, hair, true)
      box(head, 0, 0.096, -0.222, 0.752, 0.493, 0.213, hair, true)
      for (let i = 0; i < 4; i++)
        box(head, -0.283 + 0.17 * i, 0.342 + i * 0.013, 0.137, 0.207, 0.19, 0.357, hair, true).rotation.z =
          0.226
      box(head, -0.311, 0.202, 0.26, 0.117, 0.302, 0.102, hair, true)
    }
    if (bald)
      for (const i of [-1, 0, 1])
        box(head, 0.037 * i, 0.374, 0.012, 0.024, 0.095, 0.022, hair).rotation.z = 0.48
    if (mentor) {
      orb(head, 0.112, 0.522, -0.079, 0.449, 0.328, 0.429, hair)
      cyl(head, 0.11, 0.439, -0.073, 0.39, 0.052, 0.394, yellow)
      for (const s of [-1, 1]) {
        orb(head, s * 0.39, -0.09, -0.12, 0.242, 0.532, 0.393, hair)
        stick(head, [s * 0.06, -0.193, 0.319], [s * 0.108, -0.156, 0.319], 0.025, "#591d27")
      }
    }
    const specs = mentor || style % 3 === 0 || bald
    for (const s of [-1, 1]) {
      orb(head, s * 0.371, -0.052, 0.013, 0.156, 0.215, 0.131, skin)
      if (!bob) box(head, s * 0.351, 0.121, -0.1, 0.057, 0.239, 0.32, hair, true)
      if (bob) orb(head, s * 0.381, -0.157, 0.097, 0.072, 0.115, 0.061, yellow)
      box(head, s * 0.161, 0.16, 0.31, 0.176, 0.039, 0.028, hair, true).rotation.z =
        s * (bald ? -0.22 : 0.086)
      if (specs) {
        box(head, s * 0.171, 0.029, 0.324, 0.297, 0.215, 0.058, ink, true)
        box(head, s * 0.171, 0.03, 0.359, 0.246, 0.164, 0.021, "#f7f5da", true)
        box(head, s * 0.374, 0.048, 0.201, 0.041, 0.049, 0.296, ink)
      } else orb(head, s * 0.155, 0.015, 0.303, 0.15, 0.177, 0.05, paper)
      box(head, s * 0.167, -0.125, 0.303, 0.119, 0.037, 0.018, bob ? "#b56152" : "#dc896d", true)
    }
    if (specs) box(head, 0, 0.034, 0.339, 0.097, 0.054, 0.047, ink)
    box(head, 0, -0.063, 0.327, 0.098, 0.105, 0.109, skin, true)
    if (bald)
      for (const s of [-1, 1])
        box(head, s * 0.08, -0.135, 0.33, 0.19, 0.071, 0.056, hair, true).rotation.z = -s * 0.19
    box(
      head,
      0,
      -0.196,
      0.308,
      bob ? 0.129 : 0.153,
      mentor ? 0.029 : bob ? 0.062 : 0.019,
      0.027,
      bob ? "#712c38" : ink,
      true,
    ).rotation.z = style === 0 ? -0.11 : 0
    pack(head)
    const eyes = group(head, 0, specs ? 0.028 : 0.012, specs ? 0.381 : 0.334)
    for (const s of [-1, 1]) box(eyes, s * (specs ? 0.164 : 0.15), 0, 0, 0.049, 0.093, 0.026, ink, true)
    pack(eyes)
    if (seated) {
      const chair = group(body)
      box(chair, 0, 0.435, -0.006, 0.78, 0.18, 0.67, navy, true)
      box(chair, 0, 0.823, -0.25, 0.739, 0.827, 0.19, "#395268", true)
      cyl(chair, 0, 0.238, 0, 0.119, 0.404, 0.119, "#65737c")
      for (let i = 0; i < 5; i++) {
        const r = group(chair, 0, 0, 0, (2 * PI * i) / 5)
        box(r, 0, 0.119, 0.21, 0.077, 0.082, 0.425, navy)
        orb(r, 0, 0.069, 0.394, 0.127, 0.136, 0.134, ink)
      }
      pack(chair)
    }
    const animate = (t: number) => {
      head.rotation.y = Math.sin(t * 0.67 + style * 4) * 0.16 + (style === 0 ? -0.19 : 0)
      head.rotation.x = (seated ? 0.157 : 0) + Math.sin(t * 1.36 + style) * 0.054
      head.rotation.z = (style === 0 ? -0.073 : 0.018) * Math.cos(t * 0.69 + style)
      eyes.scale.y = (t + style * 0.7) % 3.61 < 0.118 ? 0.12 : 1
      eyes.position.x = Math.sin(Math.floor(t * 0.68 + style) * 5.4) * 0.018
      human.position.y = (seated ? -0.27 : 0) + Math.sin(t * (seated ? 3.78 : 1.92) + style) * 0.012
      shadowMesh.visible = true
    }
    if (!remote) actors.push(animate)
    return { body, animate }
  }

  // The title shot frames the support pod, a baffled engineer, two witnesses
  // and a monitor with enough desk space left for half a mug.
  const support = group(staticSet, 4.56, 0, 1.824)
  desk(support, 3.68, 1.24)
  block(4.56, 1.824, 3.76, 1.25)
  monitor(support, -1.265, 0.03, "chat", 2.28).scale.setScalar(0.86)
  keyboard(support, -0.19, -0.437)
  stack(support, 1.42, -0.018, 9)
  stack(support, 1.01, 0.14, 3)
  mug(support, 0.373, 0.349, yellow)
  mug(support, 0.782, -0.33, "#eb6957")
  const note = group(support, -0.343, 0.917, 0.408, 0.15)
  box(note, 0, 0, 0, 0.66, 0.179, 0.072, navy)
  panel(note, lettering("ALEX  /  IT", yellow, navy), 0, 0, 0.04, 0.638, 0.147)
  person(4.51, 1.022, -0.21, 0, true)
  person(5.54, 0.901, -0.56, 1)
  person(3.614, 0.38, 0.15, 2)
  block(4.42, 0.716, 2.65, 1.07)
  add("chat", 4.56, 1.29, 1.88, 3.55, "Talk to the team")
  add("chat", 5.48, 1.53, 1.01, 2.9, "Talk to the team")
  add("career", 3.51, 1.49, 0.35, 2.75, "Performance review")
  let nina: T.Group | undefined, ninaTag: T.Mesh | undefined
  if (internship) {
    // A clear space beside the player's monitor, on the near side of the support pod.
    const x = 1.99,
      z = 2.47
    nina = person(x, z, -0.39, 1, false, false, true).body
    block(x, z, 0.66, 0.53)
    add("mentor", x, 1.53, z, 5.3, "Talk to Nina Patel")
    const plaque = art(704, 240, (c, w) => {
      c.fillStyle = "#192238"
      c.beginPath()
      c.roundRect(4, 6, w - 8, 186, 32)
      c.fill()
      c.beginPath()
      c.moveTo(310, 187)
      c.lineTo(352, 236)
      c.lineTo(394, 187)
      c.fill()
      c.fillStyle = paper
      c.beginPath()
      c.roundRect(14, 16, w - 28, 160, 24)
      c.fill()
      c.fillStyle = yellow
      c.beginPath()
      c.roundRect(32, 33, 125, 125, 22)
      c.fill()
      c.textAlign = "center"
      c.fillStyle = "#192238"
      c.font = "900 105px Arial"
      c.fillText("!", 94, 133)
      c.textAlign = "left"
      c.font = "900 78px Arial"
      c.fillText("Nina Patel", 184, 100)
      c.fillStyle = "#14635e"
      c.font = "bold 38px Arial"
      c.fillText("SENIOR ENGINEER", 187, 149)
    })
    ninaTag = panel(scene, plaque, x, 2.775, z, 1.74, 0.593)
    const mentor = nina,
      tag = ninaTag
    actors.push((t) => {
      tag.quaternion.copy(camera.quaternion)
      tag.position.y = 2.775 + 0.028 * Math.sin(t * 2.5)
      const yaw = Math.atan2(camera.position.x - x, camera.position.z - z)
      mentor.rotation.y +=
        Math.atan2(Math.sin(yaw - mentor.rotation.y), Math.cos(yaw - mentor.rotation.y)) * 0.09
    })
  }
  for (const [x, z, r, i] of [
    [-3.8, -1.42, 1.43, 3],
    [-5.69, -1.54, -1.05, 4],
    [-6.49, 1.23, 0.81, 5],
  ]) {
    person(x, z, r, i)
    block(x, z, 0.56, 0.43)
    add("chat", x, 1.47, z, 2.45, "Talk to a coworker")
  }
  // Blue jug and taps, with a nearby stack of tiny cups.
  const cooler = group(staticSet, -7.46, 0, -1.273, 1.11)
  box(cooler, 0, 0.575, 0, 0.737, 1.15, 0.65, "#d2dad4", true)
  box(cooler, 0, 0.788, 0.333, 0.554, 0.395, 0.033, "#506d7b")
  for (const i of [-1, 1]) {
    box(cooler, 0.139 * i, 0.877, 0.387, 0.099, 0.089, 0.114, i > 0 ? red : "#598cea")
    cyl(cooler, 0.139 * i, 0.803, 0.421, 0.042, 0.137, 0.042, "#d4d6c4")
  }
  cyl(cooler, 0, 1.208, 0, 0.318, 0.185, 0.318, "#497eb4")
  cyl(cooler, 0, 1.566, 0, 0.616, 0.632, 0.616, "#5cb6dc")
  for (const y of [1.31, 1.495, 1.806]) cyl(cooler, 0, y, 0, 0.663, 0.068, 0.663, "#458bc7")
  box(cooler, -0.116, 1.62, 0.295, 0.061, 0.408, 0.027, "#9ddbee", true)
  panel(cooler, lettering("GOSSIP", navy, paper), 0, 0.399, 0.334, 0.572, 0.107)
  shade(cooler, 0, 0, 1.35, 1.28)
  block(-7.46, -1.273, 0.77, 0.77)
  add("chat", -7.46, 1.15, -1.273, 2.8, "Water cooler gossip")
  const cork = group(right, -1.99, 2.02, 0.1)
  box(cork, 0, 0, 0, 2.945, 2.03, 0.106, "#765441")
  box(cork, 0, 0, 0.053, 2.829, 1.9, 0.047, "#c68d5b")
  panel(cork, lettering("TRELLO   /   SPRINT", navy, paper), 0, 0.719, 0.098, 2.72, 0.372)
  for (let col = 0; col < 3; col++) {
    const x = (col - 1) * 0.94
    panel(cork, lettering(["TO DO", "DOING", "DONE"][col], paper, ink), x, 0.364, 0.094, 0.818, 0.171)
    for (let i = 0; i < [6, 4, 1][col]; i++) {
      const note = group(
        cork,
        x - 0.201 + (i % 2) * 0.394,
        0.023 - Math.floor(i / 2) * 0.351,
        0.099,
        ((i % 3) - 1) * 0.052,
      )
      note.rotation.z = ((i % 3) - 1) * 0.08
      box(note, 0, 0, 0, 0.341, 0.302, 0.018, [yellow, "#f49e7e", "#8bd4bc"][col])
      for (let l = 0; l < 3; l++)
        box(note, -0.03, 0.047 - l * 0.052, 0.012, 0.219 - 0.02 * l, 0.013, 0.009, "#76634d")
    }
  }
  add("board", 8.8, 1.94, -1.99, 3.3)
  const phones = group(staticSet, -3.91, 0, 4.876, -PI / 2)
  desk(phones, 2.73, 1.11)
  block(-3.91, 4.876, 1.14, 2.77)
  for (const s of [-1, 1]) {
    const p = group(phones, s * 0.627, 0, 0)
    const hot = s < 0,
      col = hot ? red : "#455973"
    box(p, 0, 0.954, 0, 0.734, 0.225, 0.64, col, true)
    box(p, 0, 1.117, -0.138, 0.76, 0.134, 0.21, col, true)
    for (const i of [-1, 1]) box(p, i * 0.32, 1.113, -0.142, 0.211, 0.178, 0.253, col, true)
    for (let i = 0; i < 9; i++)
      box(p, ((i % 3) - 1) * 0.09, 1.075, 0.066 + 0.068 * Math.floor(i / 3), 0.066, 0.021, 0.046, ivory)
    panel(p, lettering(hot ? "INCIDENTS" : "ON CALL", hot ? red : navy, paper), 0, 0.542, 0.573, 1.08, 0.216)
    add(hot ? "incidents" : "pager", -3.87, 1.044, 4.876 + s * 0.627, 2.77)
  }
  const lampMat = keep(new T.MeshBasicMaterial({ color: 0xeb5244 }))
  const siren = new T.Mesh(drum, lampMat)
  siren.scale.set(0.265, 0.308, 0.265)
  siren.position.set(-4.18, 1.131, 4.876)
  scene.add(siren)
  const flash = new T.PointLight("#ff3e25", 0, 4.1)
  flash.position.set(-4.18, 1.39, 4.876)
  scene.add(flash)
  const boss = group(staticSet, 4.25, 0, 5.862, PI)
  desk(boss, 3.48, 1.22)
  block(4.25, 5.862, 3.48, 1.22)
  mug(boss, -0.76, -0.14, paper)
  stack(boss, -1.193, 0.13, 6)
  monitor(boss, 1.02, 0, "career", 2.98)
  box(boss, 0, 0.983, 0.373, 1.312, 0.29, 0.103, "#594235")
  panel(boss, lettering("THE BOSS", yellow, navy), 0, 0.984, 0.43, 1.24, 0.233)
  person(4.25, 6.875, PI, 2, true)
  block(4.25, 6.875, 0.72, 0.72)
  add("career", 4.25, 1.26, 5.84, 3.22)
  const doorway = group(front, 0, 0, 0.06)
  box(doorway, 0, 1.291, 0, 2.094, 2.582, 0.111, navy)
  for (const s of [-1, 1]) {
    box(doorway, 0.49 * s, 1.247, 0.082, 0.94, 2.45, 0.079, "#ad8255")
    box(doorway, 0.49 * s, 1.67, 0.128, 0.673, 0.752, 0.053, "#9ec4c7")
    box(doorway, 0.169 * s, 1.036, 0.143, 0.057, 0.395, 0.065, ivory)
  }
  panel(doorway, lettering("EXIT  /  DENIED", navy, paper), 0, 2.883, 0.04, 1.694, 0.329)
  add("goals", 0, 1.49, 7.8, 2.6, internship ? "First-week guide" : "Check your shift")
  const fileRow = group(staticSet, -6.72, 0, 7.374, PI)
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.777
    box(fileRow, x, 0.85, 0, 0.73, 1.7, 0.77, "#566f77")
    for (let j = 0; j < 4; j++) {
      box(fileRow, x, 0.227 + j * 0.412, 0.393, 0.687, 0.368, 0.036, "#91a6a4")
      box(fileRow, x, 0.32 + j * 0.412, 0.423, 0.219, 0.074, 0.022, ivory)
      box(fileRow, x, 0.182 + j * 0.412, 0.457, 0.271, 0.048, 0.091, navy)
    }
  }
  block(-6.72, 7.374, 2.5, 0.8)
  add("sql", -6.72, 1.07, 7.374, 2.73, "Data archive")
  pack(staticSet)

  // Compute a true perspective fit to the element, including any off-center
  // layout from the bezel or mobile safe areas. World units per pixel are the
  // same on both axes because the final view is normal to the glass.
  const screenCenter = glass.getWorldPosition(new T.Vector3())
  const deskEye = new T.Vector3()
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
  const duration = 320
  let computer = !preview && !!live.current.computer
  let zoom = computer ? 1 : 0,
    startZoom = zoom,
    flightStart = performance.now()
  let glassElement: HTMLElement | null = null
  let monitorRoot: HTMLElement | null = null,
    surface: HTMLElement | null = null
  const screenToPlane = new T.Matrix4(),
    clipToScreen = new T.Matrix4(),
    cssProjection = new T.Matrix4()
  let fitWidth = 0.77,
    fitHeight = 0.517,
    needsRender = true
  const editing = (node: EventTarget | null) =>
    node instanceof HTMLElement && (node.isContentEditable || node.matches("input, textarea, select"))
  const free = () =>
    !preview &&
    !live.current.blocked &&
    !live.current.computer &&
    zoom === 0 &&
    !document.hidden &&
    document.hasFocus() &&
    !editing(document.activeElement)
  function measureGlass() {
    const bounds = canvas.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    // Measure an untransformed sibling. The actual app surface follows the
    // CRT mesh, including while the player walks around the desk.
    const node = document.querySelector<HTMLElement>("[data-screen-plane]")
    if (node !== glassElement) {
      if (glassElement) observer.unobserve(glassElement)
      glassElement = node
      monitorRoot = node?.closest<HTMLElement>(".crt-view") ?? null
      surface = monitorRoot?.querySelector<HTMLElement>("[data-computer-glass]") ?? null
      if (node) observer.observe(node)
    }
    const rect = node?.getBoundingClientRect()
    const visible = !!rect && rect.width > 0 && rect.height > 0
    const pxHeight = visible ? rect.height : bounds.height * 0.82
    const pxWidth = visible ? rect.width : bounds.width * 0.9
    const dx = visible ? rect.left + pxWidth / 2 - (bounds.left + bounds.width / 2) : 0
    const dy = visible ? rect.top + pxHeight / 2 - (bounds.top + bounds.height / 2) : 0
    screenToPlane.set(1 / pxWidth, 0, 0, -0.5, 0, -1 / pxHeight, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1)
    clipToScreen.set(
      bounds.width / 2,
      0,
      0,
      pxWidth / 2 - dx,
      0,
      -bounds.height / 2,
      0,
      pxHeight / 2 - dy,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
    )
    // Keep a plausible desk footprint even on ultrawide displays.
    fitHeight = Math.min(0.735, (1.62 * pxHeight) / pxWidth)
    const units = fitHeight / pxHeight
    fitWidth = pxWidth * units
    const distance = (units * bounds.height) / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)))
    deskEye.set(screenCenter.x - dx * units, screenCenter.y + dy * units, screenCenter.z + distance)
  }
  function projectScreen() {
    if (!monitorRoot || !surface) return
    const dx = camera.position.x - screenCenter.x
    const dz = camera.position.z - screenCenter.z
    // A physical monitor can only be read from its front. Beyond the desk
    // keep the WebGL texture so it can be occluded by cubicle partitions.
    if (zoom >= 1 || dz < 0.15 || (!zoom && (dz > 5.3 || Math.abs(dx) > dz * 0.93))) {
      monitorRoot.removeAttribute("data-projecting")
      return
    }
    cssProjection
      .copy(clipToScreen)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse)
      .multiply(glass.matrixWorld)
      .multiply(screenToPlane)
    const p = cssProjection.elements
    // Flatten depth only. Keep homogeneous W for the perspective divide.
    if (p[15] <= 0.1) {
      monitorRoot.removeAttribute("data-projecting")
      return
    }
    p[2] = p[6] = p[8] = p[9] = p[11] = p[14] = 0
    p[10] = 1
    const transform = "matrix3d(" + p.join(",") + ")"
    if (surface.style.getPropertyValue("--screen-pose") !== transform)
      surface.style.setProperty("--screen-pose", transform)
    monitorRoot.toggleAttribute("data-projecting", true)
  }
  function deskCamera() {
    // Use the same path in either direction. Traversals from another cubicle
    // arc over the partitions and line up with the desk before the final push.
    // Leave the last 80 ms almost stationary for the desktop's crossfade.
    const t = 1 - (1 - zoom) ** 3 * (1 + 3 * zoom)
    const across = Math.hypot(camera.position.x - deskEye.x, camera.position.z - deskEye.z)
    const arc = clamp((across - 2.6) / 3.6, 0, 1)
    const approach = 1 - (1 - t) ** 2
    camera.position.lerp(deskEye, approach)
    camera.position.y += arc * Math.sin(PI * approach) * 1.22
    camera.position.z += (0.42 + arc * 1.12) * 4 * approach * (1 - approach)
    camera.rotation.set(
      pitch * (1 - approach) - arc * Math.sin(PI * approach) * 0.36,
      pos.yaw * (1 - approach),
      0,
      "YXZ",
    )
    // Let the CRT expand into the app's aspect ratio. The physical bezel
    // retracts behind the screen as the DOM bezel takes its place.
    const expand = T.MathUtils.smoothstep(t, 0.18, 1)
    const sizeX = T.MathUtils.lerp(0.77, fitWidth, expand)
    const sizeY = T.MathUtils.lerp(0.517, fitHeight, expand)
    const sx = T.MathUtils.lerp(1, fitWidth / 1.035, expand)
    const sy = T.MathUtils.lerp(1, fitHeight / 0.88, expand)
    cabinet.scale.set(sx, sy, 1)
    glass.position.y = T.MathUtils.lerp(0.52, 0.44, expand)
    cabinet.position.y = screenCenter.y - glass.position.y * sy
    glass.scale.set(sizeX / sx, sizeY / sy, 1)
  }
  function syncComputer() {
    const focus = !preview && !!live.current.computer
    if (focus !== computer) {
      startZoom = zoom
      flightStart = performance.now()
      computer = focus
      needsRender = true
    }
    if (!preview) {
      syncLook()
      measureGlass()
    }
    canvas.parentElement?.toggleAttribute("data-approaching", computer || zoom > 0)
  }

  // Position updates travel separately from persistent simulation state.
  const remotes = new Map<string, ReturnType<typeof person> & { tag: T.Mesh }>()
  const own = live.current.state?.positions?.[live.current.state?.user]
  const seat = Math.max(0, live.current.state?.players?.indexOf(live.current.state?.user) ?? 0)
  const welcome = internship && !own && seat === 0
  const portrait = canvas.clientWidth / Math.max(canvas.clientHeight, 1) < 0.85
  const pos: Pos = {
    x: own?.x ?? (welcome ? 0.8 : [0, -1.28, 1.28, -2.24, 2.24, -1.7, 1.7, 0][seat % 8]),
    z: own?.z ?? (welcome ? (portrait ? 7.05 : 6.09) : seat > 4 ? 6.45 : 5.15),
    yaw: own?.yaw ?? (welcome ? (portrait ? -0.083 : -0.13) : 0),
  }
  const valid = (x: number, z: number) =>
    Math.abs(x) <= 8.5 &&
    Math.abs(z) <= 7.5 &&
    !rects.some(([l, r, f, b]) => x > l && x < r && z > f && z < b)
  if (!valid(pos.x, pos.z)) {
    pos.x = 0
    pos.z = 5.15
  }
  function others(t: number, dt: number) {
    const { user, positions, online = [], players = [] } = live.current.state || {}
    for (const [name, other] of remotes) if (!online.includes(name)) other.body.visible = false
    for (const name of online) {
      const target = positions?.[name]
      if (!target || name === user || !players.includes(name)) continue
      if (!remotes.has(name)) {
        const other = person(
          target.x,
          target.z,
          target.yaw + PI,
          Math.max(0, players.indexOf(name)),
          false,
          true,
        )
        const tag = panel(other.body, lettering(name, navy, yellow), 0, 2.414, 0, 1.5, 0.259)
        remotes.set(name, { ...other, tag })
      }
      const { body, animate, tag } = remotes.get(name)!
      const a = 1 - Math.exp(-dt * 15)
      body.position.x += (target.x - body.position.x) * a
      body.position.z += (target.z - body.position.z) * a
      const angle = target.yaw + PI - body.rotation.y
      body.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * a
      body.visible =
        (body.position.x - pos.x) ** 2 + (body.position.z - pos.z) ** 2 > (camera.aspect < 0.8 ? 3.4 : 1.53)
      tag.rotation.y = pos.yaw - body.rotation.y
      animate(t)
    }
  }
  let pitch = internship ? (portrait ? -0.04 : -0.015) : -0.133,
    selected: Station | undefined,
    walking = 0,
    last = -1000,
    prev = "",
    disconnected = false
  const keys = new Set<string>()
  let altHeld = false,
    resumeLock = false,
    mouseX: number | undefined,
    mouseY = 0
  const pointers = new Map<
    number,
    { x: number; z: number; lastX: number; lastZ: number; walk: boolean; moved: boolean }
  >()
  let forward = 0,
    strafe = 0
  const vec = new T.Vector3(),
    aim = new T.Vector3()
  function notify(time: number) {
    if (preview || time - last < 125) return
    const key = [pos.x, pos.z, pos.yaw].map((n) => n.toFixed(3)).join()
    if (key !== prev) {
      last = time
      prev = key
      live.current.move?.({ ...pos })
    }
  }
  function nearest(ray: T.Vector3, byPointer = false) {
    let found: Station | undefined,
      score = Infinity
    for (const item of stations) {
      // Pointer hits on the mentor are checked against her silhouette below.
      if (byPointer && item.id === "mentor") continue
      const v = vec.subVectors(item.at, camera.position),
        dist = v.length(),
        alignment = v.normalize().dot(ray)
      if (dist > item.radius || alignment < 0.76) continue
      const cost = (1 - alignment) * 5 + dist * 0.053
      if (cost < score) {
        score = cost
        found = item
      }
    }
    return found
  }
  function leave() {
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }
  function lock() {
    if (!free() || altHeld || !canvas.requestPointerLock || document.pointerLockElement) return
    // Browsers may deny capture or require a fresh click. Relative motion
    // inside the canvas already works, so a denied request is harmless.
    try {
      Promise.resolve(canvas.requestPointerLock()).catch(() => {})
    } catch {}
  }
  function syncLook() {
    const active = free()
    const mode = !active ? "off" : altHeld ? "cursor" : "mouse"
    const root = canvas.parentElement
    if (root && root.dataset.look !== mode) root.dataset.look = mode
    if (!active) {
      mouseX = undefined
      resumeLock = false
      reset()
    }
    if (!active || altHeld) leave()
  }
  function loseFocus() {
    altHeld = false
    resumeLock = false
    mouseX = undefined
    leave()
    reset()
    canvas.parentElement?.setAttribute("data-look", "off")
  }
  function visibility() {
    if (document.hidden) loseFocus()
    else syncLook()
  }
  function cursor(active: boolean) {
    if (active === altHeld) return
    if (active) resumeLock = document.pointerLockElement === canvas
    reset()
    altHeld = active
    syncLook()
    if (!active && resumeLock) {
      resumeLock = false
      lock()
    }
  }
  function interact(item = selected) {
    if (!item || !free()) return
    leave()
    reset()
    action(item.id)
  }
  function steer(dx: number, dy: number) {
    pos.yaw = T.MathUtils.euclideanModulo(pos.yaw - dx + PI, 2 * PI) - PI
    pitch = clamp(pitch - dy, -1.26, 1.19)
  }
  function reset() {
    keys.clear()
    for (const id of pointers.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }
    pointers.clear()
    forward = 0
    strafe = 0
    canvas.parentElement?.style.removeProperty("--jx")
    canvas.parentElement?.style.removeProperty("--jy")
  }
  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || !free() || editing(e.target) || e.ctrlKey || e.metaKey) return
    if (e.key === "Alt") {
      e.preventDefault()
      cursor(true)
      return
    }
    if (e.altKey || altHeld) return
    if (e.code === "KeyE" && !e.repeat) {
      e.preventDefault()
      interact()
      return
    }
    if (e.code === "KeyI" && !e.repeat) {
      e.preventDefault()
      interact(stations.find((item) => item.id === "ide"))
      return
    }
    if (
      [
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "ShiftLeft",
        "ShiftRight",
      ].includes(e.code)
    ) {
      e.preventDefault()
      keys.add(e.code)
    }
  }
  function onUp(e: KeyboardEvent) {
    keys.delete(e.code)
    if (e.key === "Alt" && altHeld) {
      if (free()) e.preventDefault()
      cursor(false)
    }
  }
  function moveMouse(e: MouseEvent) {
    if (document.pointerLockElement === canvas && free() && !altHeld && !e.altKey)
      steer(e.movementX * 0.00225, e.movementY * 0.00225)
  }
  function lockChanged() {
    mouseX = undefined
    if (!free() || altHeld) leave()
  }
  function pointerLeft(e: PointerEvent) {
    if (e.pointerType === "mouse") mouseX = undefined
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || !free()) return
    if (document.pointerLockElement === canvas) {
      if (selected && !altHeld && !e.altKey) interact()
      return
    }
    if (e.pointerType === "mouse") {
      mouseX = e.clientX
      mouseY = e.clientY
    }
    canvas.setPointerCapture?.(e.pointerId)
    const walk =
      e.pointerType !== "mouse" &&
      e.clientX < canvas.clientWidth * 0.38 &&
      e.clientY > canvas.clientHeight * 0.42
    pointers.set(e.pointerId, {
      x: e.clientX,
      z: e.clientY,
      lastX: e.clientX,
      lastZ: e.clientY,
      walk,
      moved: false,
    })
  }
  function drag(e: PointerEvent) {
    if (document.pointerLockElement === canvas || !free()) return
    if (e.pointerType === "mouse") {
      // Use local coordinates until capture is available. Rebase on entry
      // and track the free cursor while Alt is down to avoid a jump on release.
      if (e.altKey && !altHeld && !e.ctrlKey) cursor(true)
      if (mouseX !== undefined && !altHeld && !e.altKey)
        steer((e.clientX - mouseX) * 0.00225, (e.clientY - mouseY) * 0.00225)
      mouseX = e.clientX
      mouseY = e.clientY
    }
    const item = pointers.get(e.pointerId)
    if (!item) return
    const x = e.clientX - item.x,
      y = e.clientY - item.z
    if (Math.hypot(x, y) > 4) item.moved = true
    if (e.pointerType === "mouse") return
    if (item.walk) {
      forward = clamp(-y / 45, -1, 1)
      strafe = clamp(x / 45, -1, 1)
      canvas.parentElement?.style.setProperty("--jx", strafe * 23 + "px")
      canvas.parentElement?.style.setProperty("--jy", -forward * 23 + "px")
    } else if (item.moved) steer((e.clientX - item.lastX) * 0.005, (e.clientY - item.lastZ) * 0.005)
    item.lastX = e.clientX
    item.lastZ = e.clientY
  }
  const caster = new T.Raycaster()
  function release(e: PointerEvent) {
    const item = pointers.get(e.pointerId)
    pointers.delete(e.pointerId)
    if (!item || !free()) return
    if (item.walk) {
      forward = 0
      strafe = 0
      canvas.parentElement?.style.removeProperty("--jx")
      canvas.parentElement?.style.removeProperty("--jy")
    }
    if (item.moved || e.type === "pointercancel") return
    if (e.pointerType === "mouse" && !altHeld && !e.altKey) {
      // A hidden cursor aims through the reticle. Alt and touch use a
      // screen-space ray so the player can point directly at a workstation.
      if (selected) interact()
      else lock()
      return
    }
    const rect = canvas.getBoundingClientRect()
    caster.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    )
    if (nina && ninaTag) {
      const target = stations.find((station) => station.id === "mentor")!
      if (
        target.at.distanceTo(camera.position) <= target.radius &&
        (caster.intersectObject(ninaTag).length ||
          caster.intersectObject(nina, true).some((hit) => hit.point.y > 0.03))
      ) {
        interact(target)
        return
      }
    }
    const match = nearest(caster.ray.direction, true)
    if (match && vec.subVectors(match.at, camera.position).normalize().dot(caster.ray.direction) > 0.941)
      interact(match)
  }
  function lost(e: Event) {
    e.preventDefault()
    disconnected = true
    failed()
  }
  function resize() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1, Math.sqrt(2400000 / (w * h))))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = preview ? (camera.aspect > 1.28 ? 46 : 56) : clamp((69 * 1.35) / camera.aspect, 61, 85)
    camera.updateProjectionMatrix()
    if (!preview) measureGlass()
    needsRender = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  canvas.addEventListener("webglcontextlost", lost)
  if (!preview) {
    window.addEventListener("keydown", onKey)
    window.addEventListener("keyup", onUp)
    window.addEventListener("blur", loseFocus)
    window.addEventListener("focus", syncLook)
    document.addEventListener("visibilitychange", visibility)
    document.addEventListener("focusin", syncLook)
    document.addEventListener("focusout", syncLook)
    document.addEventListener("mousemove", moveMouse)
    document.addEventListener("pointerlockchange", lockChanged)
    canvas.addEventListener("pointerdown", down)
    canvas.addEventListener("pointermove", drag)
    canvas.addEventListener("pointerleave", pointerLeft)
    canvas.addEventListener("pointerup", release)
    canvas.addEventListener("pointercancel", release)
  }
  let frame = 0,
    then = -100,
    previous = "",
    elapsed = 0
  let eyeY = 1.62
  function draw(now: number) {
    if (disconnected) return
    frame = requestAnimationFrame(draw)
    const reduced = motion.matches
    const atDesk = computer && zoom === 1
    if (document.hidden || (!needsRender && now - then < (atDesk ? 125 : preview ? 32 : 14))) return
    needsRender = false
    const dt = Math.min(0.08, (now - then) / 1000)
    then = now
    elapsed += dt
    const t = reduced ? 0 : elapsed
    const state = live.current.state
    if (preview) {
      const narrow = camera.aspect < 1.04,
        offset = Math.sin(t * 0.22)
      camera.position.set(3.78 + offset * 0.11, 2.063 + Math.sin(t * 0.38) * 0.025, 4.43 + offset * 0.049)
      camera.lookAt(narrow ? 4.42 : 3.56, narrow ? 1.353 : 1.325, 1.16)
    } else if (computer || zoom > 0) {
      const travel = reduced ? 1 : Math.max(0, now - flightStart) / duration
      zoom = clamp(startZoom + travel * (computer ? 1 : -1), 0, 1)
      if (computer && (!atDesk || !glassElement?.isConnected)) measureGlass()
      camera.position.set(pos.x, eyeY, pos.z)
      deskCamera()
      if (!computer && !zoom) {
        canvas.parentElement?.removeAttribute("data-approaching")
        syncLook()
      }
      others(t, dt)
    } else {
      const pressed = (k: string) => (keys.has(k) ? 1 : 0)
      const f = pressed("KeyW") - pressed("KeyS") + forward,
        s = pressed("KeyD") - pressed("KeyA") + strafe
      const length = Math.hypot(f, s),
        speed = ((pressed("ShiftLeft") || pressed("ShiftRight") ? 5.4 : 3.35) * dt) / Math.max(1, length)
      steer(
        (pressed("ArrowRight") - pressed("ArrowLeft")) * dt * 2.2,
        (pressed("ArrowDown") - pressed("ArrowUp")) * dt * 1.57,
      )
      const dx = (s * Math.cos(pos.yaw) - f * Math.sin(pos.yaw)) * speed
      const dz = (-f * Math.cos(pos.yaw) - s * Math.sin(pos.yaw)) * speed
      if (valid(pos.x + dx, pos.z)) pos.x += dx
      if (valid(pos.x, pos.z + dz)) pos.z += dz
      walking = length ? walking + dt * 10 : 0
      eyeY = 1.62 + (reduced ? 0 : Math.sin(walking) * 0.026)
      camera.position.set(pos.x, eyeY, pos.z)
      camera.rotation.set(pitch, pos.yaw, 0, "YXZ")
      selected = nearest(camera.getWorldDirection(aim))
      const label = selected?.label || ""
      if (previous !== label) {
        previous = label
        hint(label)
      }
      notify(now)
      others(t, dt)
    }
    const incident = !!state?.incidents?.[0] && !state.incidents[0].end
    const signal = incident && (reduced || Math.sin(t * 6) > -0.3)
    lampMat.color.set(signal ? "#fff27e" : "#d52d39")
    flash.intensity = signal ? 3.9 : 0
    bulbs.forEach((m, i) => {
      if (!internship) m.color.set(i < (state?.game?.done?.length || 0) ? "#8ff889" : "#5a7975")
      else {
        const today = clamp((state?.journal?.day ?? 1) - 1, 0, 4)
        m.color.set(state?.journal?.finished || i < today ? "#8ff889" : i === today ? yellow : "#9ab6b3")
      }
    })
    for (const animate of actors) animate(t)
    renderer.render(scene, camera)
    if (!preview) projectScreen()
  }
  syncComputer()
  draw(performance.now())
  return {
    use: () => interact(),
    syncComputer,
    dispose: () => {
      disconnected = true
      monitorRoot?.removeAttribute("data-projecting")
      surface?.style.removeProperty("--screen-pose")
      cancelAnimationFrame(frame)
      leave()
      observer.disconnect()
      canvas.removeEventListener("webglcontextlost", lost)
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("keyup", onUp)
      window.removeEventListener("blur", loseFocus)
      window.removeEventListener("focus", syncLook)
      document.removeEventListener("visibilitychange", visibility)
      document.removeEventListener("focusin", syncLook)
      document.removeEventListener("focusout", syncLook)
      document.removeEventListener("mousemove", moveMouse)
      document.removeEventListener("pointerlockchange", lockChanged)
      canvas.removeEventListener("pointerdown", down)
      canvas.removeEventListener("pointermove", drag)
      canvas.removeEventListener("pointerleave", pointerLeft)
      canvas.removeEventListener("pointerup", release)
      canvas.removeEventListener("pointercancel", release)
      renderer.resetState()
      for (const item of assets) item.dispose()
      renderer.dispose()
    },
  }
}

export function Office({ state, go, move, preview = false, open, blocked = false, computer = false }: any) {
  const canvas = useRef<HTMLCanvasElement>(null),
    world = useRef<ReturnType<typeof room> | null>(null)
  const live = useRef({ state, go, move, open, blocked, computer })
  live.current = { state, go, move, open, blocked, computer }
  useLayoutEffect(() => {
    world.current?.syncComputer()
  }, [computer, blocked])
  const [current, hint] = useState(""),
    [unavailable, fail] = useState(false)
  const action = (id: string) => {
    if (live.current.blocked || live.current.computer) return
    if (id === "goals" || id === "mentor") live.current.open?.(id)
    else live.current.go?.(id)
  }
  useEffect(() => {
    if (!canvas.current || unavailable) return
    try {
      const game = room(canvas.current, live, preview, action, hint, () => fail(true))
      world.current = game
      return () => {
        game.dispose()
        world.current = null
      }
    } catch (e) {
      console.warn("Could not create the 3D office.", e)
      fail(true)
    }
  }, [preview, state?.company?.seed, !!state?.journal, unavailable])
  if (unavailable)
    return (
      <div className={"ofc-fallback" + (preview ? " ofc-preview" : "")}>
        {!preview && !computer && (
          <section>
            <h2>Office directory</h2>
            <p>3D graphics are unavailable. Open a workstation below.</p>
            <div>
              {state?.journal && <button onClick={() => action("mentor")}>Talk to Nina Patel</button>}
              {Object.entries(links).map(([id, name]) => (
                <button key={id} onClick={() => action(id)}>
                  {state?.journal && id === "goals" ? "First-week guide" : name}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    )
  return (
    <div className={"ofc" + (preview ? " ofc-preview" : "")} data-blocked={blocked || computer || undefined}>
      <canvas
        ref={canvas}
        aria-label={
          preview || computer
            ? "Office background"
            : "Walk with WASD. Move the mouse or use arrow keys to look. Hold Alt to use the cursor. Press E to interact or I for the IDE."
        }
      />
      {!preview && !computer && !blocked && (
        <>
          <div className={"ofc-reticle" + (current ? " ready" : "")} />
          <div className="ofc-stick">
            <i />
          </div>
          <div className="ofc-help">
            {current && (
              <button onClick={() => world.current?.use()}>
                <kbd>E</kbd> {current}
              </button>
            )}
            <div className="ofc-keys">
              <span>
                <kbd>WASD</kbd> Walk
              </span>
              <span>Move mouse to look</span>
              <span>
                <kbd>E</kbd> Use
              </span>
              <span>
                <kbd>I</kbd> IDE
              </span>
              <span className="ofc-alt">
                Hold <kbd>Alt</kbd> for cursor
              </span>
            </div>
            <div className="ofc-touch">Left side to walk · Drag to look</div>
          </div>
        </>
      )}
    </div>
  )
}
