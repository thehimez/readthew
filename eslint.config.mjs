import next from "eslint-config-next/core-web-vitals";
export default [
  ...next,
  {
    rules: {
      "@next/next/no-html-link-for-pages": "off",
      "@next/next/no-img-element": "off",
    },
  },
];
