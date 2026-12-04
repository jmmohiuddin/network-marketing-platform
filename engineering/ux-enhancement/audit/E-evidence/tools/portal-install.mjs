import { routes } from './portal-fixtures.mjs'
export const install = routes(process.env.SCENARIO ?? 'rich')
