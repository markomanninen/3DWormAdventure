// Etäisyys, jolla koko pelialue mahtuu perspektiivikameraan.
// Syvyys vaikuttaa joka kulman mittakaavaan erikseen.
export function forestDistance(size, width, height, fov, yaw, elevation) {
  const tan = Math.tan(fov * Math.PI / 360);
  const xLimit = tan * width / height * 0.96;
  const top = tan * Math.max(0.45, 1 - 2 * 68 / height);
  const bottom = tan * Math.max(0.45, 1 - 2 * (height <= 500 ? 30 : 63) / height);
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const up = Math.sin(elevation), forward = Math.cos(elevation);
  const edge = size / 2 + 0.38;
  let distance = 0;
  for (const x of [-edge, edge]) {
    for (const z of [-edge, edge]) {
      const along = x * sin + z * cos;
      const across = Math.abs(x * cos - z * sin);
      for (const y of [0, 1.65]) {
        const depth = along * forward + y * up;
        const vertical = y * forward - along * up;
        distance = Math.max(distance, depth + across / xLimit,
          depth + vertical / top, depth - vertical / bottom);
      }
    }
  }
  return distance;
}
