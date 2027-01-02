/** SQL for what to call someone: as on the site when they are a driver, or else as in Discord. */
export const NAME = (user: string) => `COALESCE((SELECT d.name FROM claims c JOIN drivers d ON d.id = c.driver_id WHERE c.user_id = ${user}.id AND c.status = 'confirmed'), ${user}.display_name, ${user}.username)`
