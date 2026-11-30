import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const records = sqliteTable('records', { id: text('id').primaryKey(), kind: text('kind').notNull(), data: text('data').notNull(), created: text('created').notNull(), updated: text('updated').notNull() });
export const members = sqliteTable('members', { email: text('email').primaryKey(), name: text('name').notNull(), role: text('role').notNull(), active: integer('active').notNull().default(1) });
export const credentials=sqliteTable('auth_credentials',{email:text('email').primaryKey(),password_hash:text('password_hash').notNull(),salt:text('salt').notNull()});
export const sessions=sqliteTable('auth_sessions',{token_hash:text('token_hash').primaryKey(),email:text('email').notNull(),expires:integer('expires').notNull()});
export const limits=sqliteTable('auth_limits',{key:text('key').primaryKey(),attempts:integer('attempts').notNull(),expires:integer('expires').notNull()});
