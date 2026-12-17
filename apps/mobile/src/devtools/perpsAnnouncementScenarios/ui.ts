// Babel resolves this path to `ui.nonprod` in dev and selfhost-reg builds and
// to `ui.prod` otherwise; TypeScript checks the production surface.
export * from './ui.prod';
