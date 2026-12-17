// Public IPv4, regenerated on every call. Skips loopback, private, link-local,
// and shared (CGNAT) ranges so the address looks like a real client.
export function randomPublicIp() {
  const pick = (max) => Math.floor(Math.random() * max);
  let a;
  let b;
  do {
    a = 1 + pick(223);
    b = pick(256);
  } while (
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
  return `${a}.${b}.${pick(256)}.${1 + pick(254)}`;
}

export function spoofedClientHeaders(userAgent = '') {
  const ip = randomPublicIp();
  return {
    'user-agent': userAgent,
    'x-forwarded-for': ip,
    'x-real-ip': ip,
  };
}
