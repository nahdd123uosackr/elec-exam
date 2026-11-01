/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true
  },
  async rewrites() {
    return [
      {
        source: '/images/kt/:exam/:file',
        destination: '/images/cbtbank/:file',
      },
    ];
  },
};

module.exports = nextConfig;
