/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverActions: { bodySizeLimit: '25mb' } },
  images: { domains: ['lh3.googleusercontent.com', 'drive.google.com'] },
};
module.exports = nextConfig;
