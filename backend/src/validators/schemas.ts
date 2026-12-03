import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or Email is required'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or Email is required'),
});

export const createUserSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(160)
      .optional(),
    email: z.string().trim().email('Valid email is required').max(160),
    phone: z.string().trim().min(5, 'Phone number is required').max(30),
    password: z.string().min(6, 'Password must be at least 6 characters').max(100),
    confirmPassword: z.string().optional(),
    role: z.enum(['Admin', 'Front Desk Officer', 'Corporate User']),
    officeId: z.number().int().positive().nullable().optional(),
    officeIds: z.array(z.number().int().positive()).optional(),
  })
  .refine((d) => d.confirmPassword === undefined || d.password === d.confirmPassword, {
    message: 'Initial password and confirm password do not match',
  })
  .refine(
    (d) =>
      d.role !== 'Corporate User' ||
      (d.officeIds && d.officeIds.length > 0) ||
      (typeof d.officeId === 'number' && d.officeId > 0),
    {
      message: 'Please select at least one company/floor for the Corporate User account',
    }
  );

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(160).optional(),
  phone: z.string().trim().min(5).max(30).optional(),
  role: z.enum(['Admin', 'Front Desk Officer', 'Corporate User']).optional(),
  officeId: z.number().int().positive().nullable().optional(),
  officeIds: z.array(z.number().int().positive()).optional(),
  status: z.enum(['Active', 'Disabled']).optional(),
});

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

export const createOfficeSchema = z
  .object({
    floorNumber: z.number().int().min(1).max(19),
    companyName: z.string().trim().min(2, 'Office/Company name is required').max(160).optional(),
    companyNames: z
      .array(z.string().trim().min(2, 'Company name must be at least 2 characters').max(160))
      .min(1)
      .optional(),
    contactPerson: z.string().trim().max(120).optional().default(''),
    contactPhone: z.string().trim().max(30).optional().default(''),
    suiteNumber: z.string().trim().max(40).optional().default(''),
    status: z.enum(['Active', 'Inactive']).optional().default('Active'),
    cardCount: z.number().int().min(0).max(50).optional().default(0),
  })
  .refine(
    (d) =>
      (d.companyNames && d.companyNames.length > 0) ||
      (typeof d.companyName === 'string' && d.companyName.length >= 2),
    { message: 'At least one Office/Company name is required' }
  );

export const updateOfficeSchema = z.object({
  floorNumber: z.number().int().min(1).max(19).optional(),
  companyName: z.string().trim().min(2, 'Office/Company name is required').max(160).optional(),
  contactPerson: z.string().trim().max(120).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  suiteNumber: z.string().trim().max(40).optional(),
  status: z.enum(['Active', 'Inactive']).optional(),
});

export const addOfficeCardsSchema = z.object({
  count: z.number().int().min(1, 'Must add at least 1 card').max(50, 'Maximum 50 cards at once'),
  officeIds: z.array(z.number().int().positive()).min(1).optional(),
});

export const checkInVisitorSchema = z.object({
  phone: z.string().trim().min(5, 'Phone number is required').max(30),
  fullName: z.string().trim().min(2, 'Visitor full name is required').max(120),
  additionalNames: z.array(z.string().trim().max(120)).optional().default([]),
  designationCompany: z.string().trim().max(160).optional().default(''),
  purposeOfVisit: z.string().trim().max(255).optional().default(''),
  floorNumber: z.number().int().min(1).max(19).optional(),
  officeId: z.number().int().positive('Please select a company'),
  cardId: z.number().int().positive('Please select an available visitor card'),
});
