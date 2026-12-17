// Spoofed client identity for each upstream call. Regenerated every request.

const CHROME = [120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134];
const FIREFOX = [121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133];
const SAFARI = [16, 17, 18];

const OS = [
  () => {
    const ver = `${10 + pick(6)}_${pick(16)}`;
    return {
      uaOs: `Macintosh; Intel Mac OS X ${ver}`,
      chromePlat: `"macOS"`,
      winNt: null,
    };
  },
  () => ({
    uaOs: `Windows NT ${pick(2) ? '10.0' : '11.0'}; Win64; x64`,
    chromePlat: `"Windows"`,
    winNt: true,
  }),
  () => ({
    uaOs: `X11; Linux x86_64`,
    chromePlat: `"Linux"`,
    winNt: null,
  }),
];

function pick(max) {
  return Math.floor(Math.random() * max);
}

function one(list) {
  return list[pick(list.length)];
}

// Public IPv4. Skips loopback, private, link-local, and CGNAT ranges.
export function randomPublicIp() {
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

export function randomUserAgent() {
  const os = one(OS)();
  const kind = pick(3);

  if (kind === 0) {
    const v = one(CHROME);
    return `Mozilla/5.0 (${os.uaOs}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Safari/537.36`;
  }
  if (kind === 1) {
    const v = one(FIREFOX);
    return `Mozilla/5.0 (${os.uaOs}; rv:${v}.0) Gecko/20100101 Firefox/${v}.0`;
  }
  const v = one(SAFARI);
  const webkit = `${605 + pick(4)}.1.${10 + pick(40)}`;
  return `Mozilla/5.0 (${os.uaOs}) AppleWebKit/${webkit} (KHTML, like Gecko) Version/${v}.${pick(4)} Safari/${webkit}`;
}

export function spoofedClient() {
  const ip = randomPublicIp();
  const userAgent = randomUserAgent();
  return {
    ip,
    userAgent,
    headers: {
      'user-agent': userAgent,
      'x-forwarded-for': ip,
      'x-real-ip': ip,
      'x-client-ip': ip,
      'cf-connecting-ip': ip,
      'true-client-ip': ip,
    },
  };
}

// Prefer the shared helper name used by older call sites.
export function spoofedClientHeaders() {
  return spoofedClient().headers;
}
