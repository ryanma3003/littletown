// Phase is a fraction of one playable day. Dawn finishes at the wrap to morning.
export function timeOfDay(phase) {
  if (phase < 0.2) return 'morning';
  if (phase < 0.55) return 'daytime';
  if (phase < 0.72) return 'sunset';
  return 'night';
}

function fade(start, end, phase) {
  const t = Math.max(0, Math.min(1, (phase - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

export function nightLight(phase) {
  return fade(0.63, 0.76, phase) * (1 - fade(0.91, 1, phase));
}

export function tintWorld(ctx, cam, view, phase, night) {
  const dawn = 1 - fade(0, 0.2, phase) + fade(0.91, 1, phase);
  const sunset = fade(0.52, 0.64, phase) * (1 - fade(0.64, 0.76, phase));
  if (dawn || sunset) {
    ctx.fillStyle = dawn ? '#ffce77' : '#ff7745';
    ctx.globalAlpha = dawn * 0.14 + sunset * 0.29;
    ctx.fillRect(cam.x, cam.y, view.w, view.h);
  }
  if (night) {
    ctx.fillStyle = '#19265e';
    ctx.globalAlpha = night * 0.43;
    ctx.fillRect(cam.x, cam.y, view.w, view.h);
  }
  ctx.globalAlpha = 1;
}

function glow(ctx, x, y, radius) {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, '#fff8bfc9');
  halo.addColorStop(0.4, '#ffce6555');
  halo.addColorStop(1, '#ffc75c00');
  ctx.fillStyle = halo;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// Window centres and pane bounds relative to each facade's foot anchor.
const windows = {
  house_home: [[-59,-199,42,32],[58,-199,42,32],[-99,-95,36,37],[93,-96,40,27]],
  house_bakery: [[-81,-215,39,36],[79,-215,39,36],[-100,-94,45,36],[97,-94,45,36]],
  house_school: [[-110,-148,36,26],[110,-148,36,26],[-110,-80,39,34],[110,-80,39,34]],
  house_clinic: [[-96,-109,42,41],[96,-109,42,41]],
  house_market: [[-69,-57,47,42],[69,-57,47,42]],
  house_library: [[-70,-80,35,24],[70,-80,35,24]],
  house_workshop: [[-73,-54,38,40],[73,-54,38,40]],
};

export function lightProp(ctx, kind, x, y, night) {
  const panes = windows[kind];
  if (!panes && kind !== 'lamp') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= night;
  if (kind === 'lamp') {
    glow(ctx, 0, -139, 79);
    glow(ctx, 0, -2, 67);
    ctx.fillStyle = '#fff6ae';
    ctx.beginPath();
    ctx.ellipse(0, -139, 9, 12, 0, 0, 2 * Math.PI);
    ctx.fill();
  } else {
    for (const [cx, cy, w, h] of panes) {
      glow(ctx, cx, cy, w * 1.35);
      ctx.fillStyle = '#ffdf79de';
      for (const dx of [-w / 2, 2]) {
        for (const dy of [-h / 2, 2]) {
          ctx.fillRect(cx + dx, cy + dy, w / 2 - 2, h / 2 - 2);
        }
      }
    }
  }
  ctx.restore();
}

export function nightSky(ctx, cam, width, top, height, night, raining) {
  if (!night) return;
  // Keep the moon inside the exposed sky on shorter landscape screens.
  const visibleTop = Math.max(top, cam.y);
  const skyHeight = top + height * 0.58 - visibleTop;
  ctx.save();
  ctx.translate(cam.x, visibleTop);
  ctx.globalAlpha = night;
  const sky = ctx.createLinearGradient(0, top - visibleTop, 0, top + height - visibleTop);
  sky.addColorStop(0, '#17255d');
  sky.addColorStop(0.65, '#4c519d55');
  sky.addColorStop(1, '#51539200');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, -visibleTop);
  if (raining) {
    ctx.restore();
    return;
  }
  ctx.globalAlpha *= fade(16, 62, skyHeight);
  ctx.fillStyle = '#fff9cc';
  for (let i = 0; i < 42; i++) {
    const x = ((i * 137) % 101) / 101 * width;
    const y = (0.03 + (i * 29 % 43) / 48) * skyHeight;
    ctx.fillRect(x, y, 2, 2);
    if (i % 5 === 0) {
      ctx.fillRect(x - 2, y, 6, 1);
      ctx.fillRect(x, y - 2, 1, 6);
    }
  }
  ctx.translate(width * 0.72, skyHeight * 0.55);
  glow(ctx, 0, 0, 50);
  ctx.fillStyle = '#fff6be';
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0.1, 1.53 * Math.PI);
  ctx.bezierCurveTo(-9, -7, 5, 9, 22, 2);
  ctx.fill();
  ctx.restore();
}
