/**
 * Cloudflare Pages Function：APT 源 .deb 下载重定向（/apt/pool/...）。
 *
 * 索引文件（Packages / Release / InRelease / gpg.key）静态托管在 Cloudflare Pages，
 * 大体积 .deb 文件直接 302 重定向到对应的 GitHub Releases 资产；
 * apt 客户端原生跟随 302 并使用签名过的 Packages 中的 SHA256 严格校验文件完整性。
 */

const DEB_FILE_RE = /^WrongNotebook-Linux-([0-9A-Za-z.+-]+)-(amd64|arm64)\.deb$/;

export function onRequestGet({ params }) {
  const segments = Array.isArray(params?.path)
    ? params.path
    : params?.path
      ? [params.path]
      : [];
  const fileName = segments.at(-1) || '';
  const match = DEB_FILE_RE.exec(fileName);
  if (!match) {
    return new Response('Not Found', { status: 404 });
  }
  const version = match[1];
  const target = `https://github.com/margrop/wrong-notebook/releases/download/v${encodeURIComponent(version)}/${encodeURIComponent(fileName)}`;
  return Response.redirect(target, 302);
}

export function onRequestHead(context) {
  return onRequestGet(context);
}
