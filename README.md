# AoA Avatar Editor

Live: https://editor.alienonape.com

3D wearable and tattoo editor for Alien on Ape avatars, including ABDUCTION INK.

## Local development

```bash
npm install
npm test
npx vercel dev
```

The editor is a static site in `public/` plus Vercel serverless functions in `api/`. Wallet sign-in and asset storage need the deployment environment variables; none are included in this repository.

## License

MIT. See [LICENSE](LICENSE).
