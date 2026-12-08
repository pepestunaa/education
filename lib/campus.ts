import { ApiError } from "./http";

const authOrigin = "https://auth.umk.ac.id";
const krsOrigin = "https://krs.umk.ac.id";
const kanalOrigin = "https://kanal.umk.ac.id";
const photoOrigin = "https://ws.umk.ac.id";
const questionnaireOrigin = "https://kuesioner.umk.ac.id";
const permittedPaths = new Map([
  [authOrigin, /^\/(?:login)?\/?$/],
  [krsOrigin, /^\/(?:beranda|makulditawarkan|(?:auth(?:entication)?|sso|login|callback)(?:\/[\w.%=-]+)*)?\/?$/],
  [kanalOrigin, /^\/(?:dashboard|(?:auth(?:entication)?|sso|login|callback|profile|profil)(?:\/[\w.%=-]+)*|mahasiswa\/(?:profil|profile))?\/?$/],
]);
const maxHtmlBytes = 2 * 1024 * 1024;

function unavailable() {
  return new ApiError(502, "Layanan login UMK belum dapat memverifikasi profilmu. Coba lagi nanti.");
}

function loginRejected() {
  return new ApiError(401, "Keanggotaan MCC belum bisa diverifikasi. Periksa NIM dan kata sandimu.");
}

function campusPage(value: string, base: URL) {
  const url = new URL(value, base);
  if (url.username || url.password) throw unavailable();
  if (url.origin === questionnaireOrigin) {
    throw new ApiError(409, "UMK meminta pengisian kuesioner. Isi kuesioner di portal kampus, lalu coba masuk lagi.");
  }
  if (!permittedPaths.get(url.origin)?.test(url.pathname)) throw unavailable();
  return url;
}

type CampusCookie = {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  expires: number;
};

function domainMatches(host: string, domain: string) {
  return host === domain || host.endsWith("." + domain);
}

function pathMatches(pathname: string, path: string) {
  return pathname === path || pathname.startsWith(path.endsWith("/") ? path : path + "/");
}

class CampusCookies {
  private cookies = new Map<string, CampusCookie>();

  update(url: URL, headers: Headers) {
    const nativeHeaders = headers as Headers & { getAll?(name: string): string[]; getSetCookie?(): string[] };
    const lines = nativeHeaders.getAll?.("Set-Cookie") ?? nativeHeaders.getSetCookie?.() ?? [];
    for (const line of lines.slice(0, 20)) {
      if (line.length > 4096) continue;
      const [pair, ...attributes] = line.split(";");
      const separator = pair.indexOf("=");
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (!/^[\w-]+$/.test(name) || !/^[\x21-\x7E]*$/.test(value)) continue;
      const options = new URLSearchParams(attributes.map(attribute => {
        const [key, ...rest] = attribute.trim().split("=");
        return [key.toLowerCase(), rest.join("=")];
      }));
      const domain = options.get("domain")?.replace(/^\./, "").toLowerCase() || url.hostname;
      if (!domainMatches(url.hostname, domain) || !domainMatches(domain, "umk.ac.id")) continue;
      const optionPath = options.get("path");
      const path = optionPath?.startsWith("/") ? optionPath : url.pathname.slice(0, url.pathname.lastIndexOf("/")) || "/";
      if (name.startsWith("__Host-") && (options.has("domain") || path !== "/")) continue;
      const maxAge = options.get("max-age");
      const expiry = Date.parse(options.get("expires") || "");
      const expires = maxAge != null && /^-?\d+$/.test(maxAge)
        ? Date.now() + Number(maxAge) * 1000
        : Number.isFinite(expiry) ? expiry : Infinity;
      const key = [domain, path, name].join("/");
      if (expires <= Date.now()) this.cookies.delete(key);
      else this.cookies.set(key, { name, value, domain, hostOnly: !options.has("domain"), path, expires });
    }
  }

  header(url: URL) {
    return [...this.cookies.values()]
      .filter(cookie => cookie.expires > Date.now() && pathMatches(url.pathname, cookie.path)
        && (cookie.hostOnly ? url.hostname === cookie.domain : domainMatches(url.hostname, cookie.domain)))
      .sort((a, b) => b.path.length - a.path.length)
      .map(cookie => cookie.name + "=" + cookie.value)
      .join("; ");
  }
}

async function readHtml(response: Response, rewriter: HTMLRewriter) {
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!response.ok || (type !== "text/html" && type !== "application/xhtml+xml") || !response.body
    || Number(response.headers.get("content-length")) > maxHtmlBytes) {
    await response.body?.cancel();
    throw unavailable();
  }
  let size = 0;
  const bounded = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > maxHtmlBytes) throw unavailable();
      controller.enqueue(chunk);
    },
  }));
  const html = new Response(bounded, { headers: { "content-type": type } });
  await rewriter.transform(html).body?.pipeTo(new WritableStream());
}

async function campusRequest(url: URL, cookies: CampusCookies, signal: AbortSignal, form?: URLSearchParams) {
  if (form && (url.origin !== authOrigin || url.pathname !== "/login")) throw unavailable();
  const headers = new Headers({ Accept: "text/html, application/xhtml+xml", "Cache-Control": "no-store" });
  const cookie = cookies.header(url);
  if (cookie) headers.set("Cookie", cookie);
  if (form) {
    headers.set("Origin", authOrigin);
    headers.set("Referer", url.href);
  }
  const response = await fetch(url, { headers, redirect: "manual", signal, method: form ? "POST" : "GET", body: form });
  cookies.update(url, response.headers);
  return response;
}

async function readLoginToken(response: Response, login: URL) {
  let token = "";
  let matchingForm = false;
  let passwordField = false;
  const rewriter = new HTMLRewriter()
    .on("form", {
      element(element) {
        const action = element.getAttribute("action");
        matchingForm = !!action && new URL(action, login).href === login.href
          && element.getAttribute("method")?.toLowerCase() === "post";
        element.onEndTag(() => { matchingForm = false; });
      },
    })
    .on("form input", {
      element(element) {
        if (!matchingForm) return;
        const name = element.getAttribute("name");
        if (name === "_token") token = element.getAttribute("value") || "";
        if (name === "password" && element.getAttribute("type")?.toLowerCase() === "password") passwordField = true;
      },
    });
  await readHtml(response, rewriter);
  if (!passwordField || !/^[A-Za-z0-9_-]{16,256}$/.test(token)) throw unavailable();
  return token;
}

async function followCampusGet(start: URL, cookies: CampusCookies, signal: AbortSignal) {
  let url = start;
  for (let attempt = 0; attempt < 7; attempt++) {
    if (url.origin === authOrigin && url.pathname === "/login") throw loginRejected();
    const response = await campusRequest(url, cookies, signal);
    if (![301, 302, 303, 307, 308].includes(response.status)) return { response, url };
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location) throw unavailable();
    url = campusPage(location, url);
  }
  throw unavailable();
}

async function signInTo(origin: string, username: string, password: string, signal: AbortSignal) {
  const cookies = new CampusCookies();
  const login = new URL("/login", authOrigin);
  login.searchParams.set("redirect", btoa(origin + "/"));
  const token = await readLoginToken(await campusRequest(login, cookies, signal), login);
  const form = new URLSearchParams({ _token: token, username, password });
  const signedIn = await campusRequest(login, cookies, signal, form);
  const location = signedIn.headers.get("location");
  await signedIn.body?.cancel();
  if (signedIn.status === 429) throw new ApiError(429, "UMK membatasi percobaan login. Tunggu sebentar sebelum mencoba lagi.");
  if (signedIn.status === 401 || (signedIn.status === 200 && !location)) throw loginRejected();
  if (![301, 302, 303].includes(signedIn.status) || !location) throw unavailable();
  const landing = await followCampusGet(campusPage(location, login), cookies, signal);
  if (landing.url.origin !== origin) {
    await landing.response.body?.cancel();
    throw unavailable();
  }
  return { ...landing, cookies };
}

type ProfileBlock = { nims: Set<string>; names: Set<string> };

async function readKrsProfile(response: Response) {
  const blocks: ProfileBlock[] = [];
  const openBlocks: ProfileBlock[] = [];
  let nimText = "";
  let nameText = "";
  const rewriter = new HTMLRewriter()
    .on("div, section, article, header, td, li, p", {
      element(element) {
        const block: ProfileBlock = { nims: new Set(), names: new Set() };
        openBlocks.push(block);
        element.onEndTag(() => {
          const index = openBlocks.indexOf(block);
          if (index !== -1) openBlocks.splice(index, 1);
          if (block.nims.size === 1 && block.names.size === 1) blocks.push(block);
        });
      },
    })
    .on("a.link-primary", {
      element(element) {
        const parents = openBlocks.slice(-2);
        nimText = "";
        element.onEndTag(() => {
          const nim = nimText.trim().normalize("NFKC");
          if (/^\d{4,24}$/.test(nim)) for (const parent of parents) parent.nims.add(nim);
        });
      },
      text(chunk) { nimText += chunk.text; },
    })
    .on("h5", {
      element(element) {
        const parents = openBlocks.slice(-2);
        nameText = "";
        element.onEndTag(() => {
          const name = nameText.trim().replace(/\s+/g, " ");
          if (name.length > 1 && name.length <= 100 && /\p{L}/u.test(name)) {
            for (const parent of parents) parent.names.add(name);
          }
        });
      },
      text(chunk) { nameText += chunk.text; },
    });
  await readHtml(response, rewriter);
  const profiles = new Map<string, { nim: string; name: string }>();
  for (const block of blocks) {
    const [nim] = block.nims;
    const [name] = block.names;
    profiles.set(JSON.stringify([nim, name]), { nim, name });
  }
  return profiles.size === 1 ? profiles.values().next().value : undefined;
}

export async function authenticateCampus(username: string, password: string) {
  const signal = AbortSignal.timeout(25_000);
  try {
    const landing = await signInTo(krsOrigin, username, password, signal);
    let profile = await readKrsProfile(landing.response);
    if (!profile && landing.url.pathname !== "/makulditawarkan") {
      const dashboard = await followCampusGet(new URL("/makulditawarkan", krsOrigin), landing.cookies, signal);
      if (dashboard.url.origin !== krsOrigin) {
        await dashboard.response.body?.cancel();
        throw unavailable();
      }
      profile = await readKrsProfile(dashboard.response);
    }
    if (!profile) throw unavailable();
    return profile;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (signal.aborted) throw new ApiError(504, "Server UMK terlalu lama merespons. Coba lagi nanti.");
    throw unavailable();
  }
}

async function readKanalPhoto(response: Response) {
  let image: string | null = null;
  let refresh: string | null = null;
  const rewriter = new HTMLRewriter()
    .on("#profile-setting img[src]", { element(element) { image ||= element.getAttribute("src"); } })
    .on('meta[http-equiv="refresh"]', {
      element(element) {
        const content = element.getAttribute("content");
        refresh ||= content?.match(/;\s*url\s*=\s*['"]?([^'"]+?)['"]?\s*$/i)?.[1] || null;
      },
    });
  await readHtml(response, rewriter);
  return { image: image as string | null, refresh: refresh as string | null };
}

export async function fetchCampusPhoto(username: string, password: string) {
  const signal = AbortSignal.timeout(8_000);
  try {
    const landing = await signInTo(kanalOrigin, username, password, signal);
    let page = await readKanalPhoto(landing.response);
    if (!page.image) {
      const next = page.refresh ? campusPage(page.refresh, landing.url) : new URL("/dashboard", kanalOrigin);
      if (next.origin !== kanalOrigin) return null;
      const dashboard = await followCampusGet(next, landing.cookies, signal);
      if (dashboard.url.origin !== kanalOrigin) {
        await dashboard.response.body?.cancel();
        return null;
      }
      page = await readKanalPhoto(dashboard.response);
      if (!page.image && dashboard.url.pathname !== "/dashboard") {
        const profile = await followCampusGet(new URL("/dashboard", kanalOrigin), landing.cookies, signal);
        if (profile.url.origin !== kanalOrigin) {
          await profile.response.body?.cancel();
          return null;
        }
        page = await readKanalPhoto(profile.response);
      }
    }
    if (!page.image) return null;
    const image = new URL(page.image, kanalOrigin);
    if (image.origin !== kanalOrigin || image.username || image.password) return null;
    const encoded = image.pathname.match(/^\/mahasiswa\/fotoprofil\/(.+)$/)?.[1];
    if (!encoded) return null;
    const url = new URL(atob(decodeURIComponent(encoded).replace(/-/g, "+").replace(/_/g, "/")));
    return url.origin === photoOrigin && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
