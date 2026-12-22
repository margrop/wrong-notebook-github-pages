/**
 * Cloudflare Pages Function：群晖 DSM 7 SPK 套件源入口（/spk 与 /spk/）。
 *
 * - 群晖套件中心发送 POST 表单请求（或带 arch/major/unique 参数、Accept: application/json 的 GET 请求）时，
 *   读取静态资源 /spk/manifest.json，按架构、DSM 版本、语言与更新通道过滤并返回标准 JSON `{"packages":[...]}`。
 * - 普通浏览器访问 GET /spk/ 时放行至静态页面 dist/spk/index.html。
 */

function parseDsmVersion(input) {
  if (input && typeof input === 'object') {
    return [
      Number(input.major ?? 0) || 0,
      Number(input.minor ?? 0) || 0,
      Number(input.micro ?? 0) || 0,
      Number(input.build ?? 0) || 0,
    ];
  }
  const [verPart = '0', buildPart = '0'] = String(input ?? '').trim().split('-');
  const [major = '0', minor = '0', micro = '0'] = verPart.split('.');
  return [Number(major) || 0, Number(minor) || 0, Number(micro) || 0, Number(buildPart) || 0];
}

function compareDsmVersion(a, b) {
  const va = parseDsmVersion(a);
  const vb = parseDsmVersion(b);
  for (let i = 0; i < 4; i += 1) {
    if (va[i] !== vb[i]) return va[i] < vb[i] ? -1 : 1;
  }
  return 0;
}

function resolveArchGroup(dsmArch, manifest) {
  const normalized = String(dsmArch ?? '').trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === 'noarch') return 'noarch';
  for (const [group, meta] of Object.entries(manifest?.archs ?? {})) {
    if (group.toLowerCase() === normalized) return group;
    if ((meta?.aliases ?? []).some((alias) => String(alias).toLowerCase() === normalized)) {
      return group;
    }
  }
  return null;
}

function pickLocalized(map, language) {
  const lang = String(language ?? '').trim().toLowerCase();
  if (lang && map?.[lang]) return map[lang];
  if (lang.startsWith('zh')) return map?.chs || map?.default || '';
  if (lang.startsWith('en')) return map?.enu || map?.default || '';
  return map?.default || map?.chs || map?.enu || '';
}

export function querySpkManifest(manifest, params = {}) {
  const language = String(params.language ?? 'chs').trim().toLowerCase();
  const channel = String(params.package_update_channel ?? 'stable').trim().toLowerCase();
  const includeBeta = channel === 'beta';

  const hasDsmVersion = params.major !== undefined && params.major !== '';
  const dsmVersion = hasDsmVersion
    ? {
        major: Number(params.major) || 0,
        minor: Number(params.minor ?? 0) || 0,
        micro: Number(params.micro ?? 0) || 0,
        build: Number(params.build ?? 0) || 0,
      }
    : null;

  const requestedArch = String(params.arch ?? '').trim();
  const archGroup = requestedArch ? resolveArchGroup(requestedArch, manifest) : null;
  const pkgMeta = manifest.package;
  const sourceMeta = manifest.source;

  const packages = (manifest.builds ?? [])
    .filter((build) => {
      if (build.beta && !includeBeta) return false;
      if (dsmVersion && compareDsmVersion(dsmVersion, build.osMinVer || pkgMeta.osMinVer) < 0) {
        return false;
      }
      if (requestedArch) {
        if (!archGroup) return false;
        if (build.arch !== 'noarch' && build.arch !== archGroup) return false;
      }
      return true;
    })
    .map((build) => {
      const entry = {
        package: build.package || pkgMeta.id,
        version: build.version,
        dname: pickLocalized(pkgMeta.displayName, language),
        desc: pickLocalized(pkgMeta.description, language),
        link: build.link,
        md5: build.md5,
        size: build.size,
        thumbnail: pkgMeta.thumbnail,
        thumbnail_retina: pkgMeta.thumbnailRetina,
        snapshot: pkgMeta.snapshot ?? [],
        maintainer: sourceMeta.maintainer,
        maintainer_url: sourceMeta.maintainerUrl,
        distributor: sourceMeta.distributor,
        distributor_url: sourceMeta.distributorUrl,
        startable: pkgMeta.flags?.startable ?? 'yes',
        qinst: Boolean(pkgMeta.flags?.qinst ?? false),
        qstart: Boolean(pkgMeta.flags?.qstart ?? false),
        qupgrade: Boolean(pkgMeta.flags?.qupgrade ?? true),
        beta: Boolean(build.beta),
      };
      if (pkgMeta.deppkgs && Object.keys(pkgMeta.deppkgs).length > 0) {
        entry.deppkgs = pkgMeta.deppkgs;
      }
      return entry;
    });

  return { packages };
}

function isDsmApiRequest(request, url) {
  if (request.method.toUpperCase() === 'POST') return true;
  if (url.searchParams.has('arch') || url.searchParams.has('major') || url.searchParams.has('unique')) {
    return true;
  }
  if ((request.headers.get('accept') || '').includes('application/json')) return true;
  return false;
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  if (!isDsmApiRequest(request, url)) {
    return next();
  }

  const manifestResp = await env.ASSETS.fetch(new URL('/spk/manifest.json', url.origin));
  if (!manifestResp.ok) {
    return new Response(JSON.stringify({ packages: [], error: 'SPK manifest unavailable' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
  const manifest = await manifestResp.json();

  const params = Object.fromEntries(url.searchParams.entries());
  if (request.method.toUpperCase() === 'POST') {
    const bodyText = await request.text();
    const form = new URLSearchParams(bodyText);
    for (const [key, value] of form.entries()) {
      params[key] = value;
    }
  }

  const payload = querySpkManifest(manifest, params);
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
