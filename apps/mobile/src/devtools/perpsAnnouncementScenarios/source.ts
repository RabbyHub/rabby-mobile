// Babel resolves this path to `source.nonprod` in dev and selfhost-reg builds
// and to `source.prod` otherwise; TypeScript checks the production surface.
export * from './source.prod';
