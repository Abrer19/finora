import { z } from 'zod'

export const registerSchema = z
  .object({
    fullName: z.string({ error: 'Full name is required' }).trim().min(2, 'Full name must contain at least 2 characters').max(100, 'Full name must contain at most 100 characters'),
    email: z.string({ error: 'Email is required' }).trim().max(254, 'Email must contain at most 254 characters').email('Email must be a valid email address').transform((email) => email.toLowerCase()),
    password: z.string({ error: 'Password is required' }).min(15, 'Password must contain at least 15 characters').max(128, 'Password must contain at most 128 characters'),
    confirmPassword: z.string({ error: 'Password confirmation is required' }),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export const loginSchema = z.object({
  email: z.string({ error: 'Email is required' }).trim().max(254).email('Email must be a valid email address').transform((email) => email.toLowerCase()),
  password: z.string({ error: 'Password is required' }).min(1).max(128),
}).strict()
