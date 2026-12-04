import React, { useEffect, useRef } from 'react'
import './visuals.css'

const WIDTH = 390
const HEIGHT = 210

// Map a single chip-space drawing onto the illustration's three isometric axes.
function point(x, y, z = 0) {
  return [WIDTH / 2 + (x - y) * 0.88, 135 + (x + y) * 0.37 - z]
}

function drawTwin(context) {
  const line = (coordinates, color, weight = 1) => {
    context.beginPath()
    coordinates.forEach(([x, y, z], index) => {
      const pixel = point(x, y, z)
      if (index === 0) context.moveTo(...pixel)
      else context.lineTo(...pixel)
    })
    context.lineWidth = weight
    context.strokeStyle = color
    context.stroke()
  }
  const polygon = (coordinates, fill, stroke) => {
    context.beginPath()
    coordinates.forEach(([x, y, z], index) => {
      const pixel = point(x, y, z)
      if (index === 0) context.moveTo(...pixel)
      else context.lineTo(...pixel)
    })
    context.closePath()
    context.fillStyle = fill
    context.fill()
    if (stroke) {
      context.strokeStyle = stroke
      context.lineWidth = 0.85
      context.stroke()
    }
  }
  const square = (r, z) => [
    [-r, -r, z],
    [r, -r, z],
    [r, r, z],
    [-r, r, z],
  ]
  const slab = (r, z, depth, top, right, left, edge) => {
    polygon(
      [
        [-r, r, z],
        [r, r, z],
        [r, r, z - depth],
        [-r, r, z - depth],
      ],
      left,
      edge,
    )
    polygon(
      [
        [r, -r, z],
        [r, r, z],
        [r, r, z - depth],
        [r, -r, z - depth],
      ],
      right,
      edge,
    )
    polygon(square(r, z), top, edge)
  }
  const pin = (x, y, z, color, r = 2) => {
    const [px, py] = point(x, y, z)
    context.beginPath()
    context.ellipse(px, py, r, r * 0.55, 0, 0, 2 * Math.PI)
    context.fillStyle = color
    context.fill()
  }

  const light = context.createRadialGradient(
    WIDTH / 2,
    114,
    1,
    WIDTH / 2,
    114,
    126,
  )
  light.addColorStop(0, 'rgba(74, 244, 171, .20)')
  light.addColorStop(1, 'rgba(74, 244, 171, 0)')
  context.fillStyle = light
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.lineJoin = 'round'
  context.lineCap = 'round'

  for (let i = -160; i <= 160; i += 16) {
    line(
      [
        [i, -165],
        [i, 165],
      ],
      'rgba(116, 217, 172, .09)',
      0.65,
    )
    line(
      [
        [-165, i],
        [165, i],
      ],
      'rgba(116, 217, 172, .09)',
      0.65,
    )
  }
  const traces = [
    [
      [-55, -35],
      [-85, -35],
      [-85, -68],
      [-137, -68],
    ],
    [
      [-55, -18],
      [-101, -18],
      [-101, 12],
      [-144, 12],
    ],
    [
      [-55, 34],
      [-91, 34],
      [-91, 87],
      [-115, 87],
    ],
    [
      [-22, 55],
      [-22, 92],
      [-52, 92],
      [-52, 136],
    ],
    [
      [36, 55],
      [36, 90],
      [76, 90],
      [76, 121],
    ],
    [
      [55, 20],
      [90, 20],
      [90, -7],
      [127, -7],
    ],
    [
      [55, -24],
      [83, -24],
      [83, -88],
      [112, -88],
    ],
    [
      [30, -55],
      [30, -89],
      [70, -89],
      [70, -122],
    ],
    [
      [-25, -55],
      [-25, -85],
      [-53, -85],
      [-53, -124],
    ],
  ]
  traces.forEach((trace, index) => {
    line(trace, index % 3 === 0 ? '#66b894' : '#3b8061', 0.8)
    const [x, y] = trace.at(-1)
    pin(x, y, 0, '#276d50', 5)
    pin(x, y, 0, '#a9efbd', 2.3)
  })

  slab(57, 11, 7, '#204c3c', '#102f28', '#205943', '#41876a')
  slab(49, 22, 5, '#27694b', '#194233', '#44875e', '#66aa83')
  slab(53, 35, 6, '#2f7054', '#214c3b', '#397958', '#89c99d')
  slab(46, 46, 6, '#3c7753', '#1b4335', '#428962', '#98dab2')
  slab(49, 58, 5, '#6da981', '#285a46', '#57956f', '#bfefbd')
  for (let i = -38; i <= 38; i += 6) {
    line(
      [
        [i, 48, 58.2],
        [i, 41, 58.2],
      ],
      '#b0d8a5',
      1,
    )
    line(
      [
        [48, i, 58.2],
        [41, i, 58.2],
      ],
      '#a6d6aa',
      1,
    )
    line(
      [
        [-48, i, 58.2],
        [-41, i, 58.2],
      ],
      '#427355',
      1,
    )
    line(
      [
        [i, -48, 58.2],
        [i, -41, 58.2],
      ],
      '#427355',
      1,
    )
  }
  polygon(square(36, 59), '#315c43', '#d9f4b7')
  slab(30, 64, 3, '#194133', '#18372b', '#2b654a', '#8cba8c')
  // Contour ridges on the die evoke a professional knowledge fingerprint.
  for (let ridge = 0; ridge < 7; ridge += 1) {
    const stations = []
    const radius = 4 + ridge * 2.3
    for (let i = 0; i <= 54; i += 1) {
      const angle = -1.0 + (i / 54) * (4.9 + ridge * 0.06)
      const x = radius * Math.cos(angle) + Math.sin(2 * angle) * 2.1
      const y = radius * 1.18 * Math.sin(angle) - x * 0.15
      stations.push([x, y, 64.5])
    }
    line(stations, ridge % 3 === 1 ? '#e9f6b4' : '#acdf96', 1.25)
  }
  for (const x of [-42, 42]) {
    for (const y of [-42, 42]) pin(x, y, 58.3, '#ecf7cd', 1.5)
  }
}

export function TwinConstellation({ className = '' }) {
  const element = useRef(null)
  useEffect(() => {
    const canvas = element.current
    const render = () => {
      const cssWidth = canvas.getBoundingClientRect().width
      if (!cssWidth) return
      const scale =
        (cssWidth * Math.min(window.devicePixelRatio || 1, 3)) / WIDTH
      canvas.width = Math.round(WIDTH * scale)
      canvas.height = Math.round(HEIGHT * scale)
      const context = canvas.getContext('2d')
      if (!context) return
      context.setTransform(scale, 0, 0, scale, 0, 0)
      drawTwin(context)
    }
    render()
    const observer = new ResizeObserver(render)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])
  return (
    <canvas
      className={`st-constellation ${className}`}
      ref={element}
      width={WIDTH}
      height={HEIGHT}
      aria-hidden="true"
    />
  )
}
