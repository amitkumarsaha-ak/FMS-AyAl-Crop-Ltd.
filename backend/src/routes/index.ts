import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { login, getMe, forgotPassword } from '../controllers/authController';
import { getDashboardStats } from '../controllers/dashboardController';
import {
  listVisitors,
  exportVisitorsCsv,
  listCards,
  checkInVisitor,
  checkOutVisitor,
  deleteVisitor,
} from '../controllers/visitorController';
import {
  listFloors,
  listOffices,
  createOffice,
  updateOffice,
  deleteOffice,
  addOfficeCards,
  deleteOfficeCard,
} from '../controllers/officeController';
import {
  listUsers,
  createUser,
  updateUser,
  resetUserPassword,
  deleteUser,
} from '../controllers/userController';

const router = Router();

// Public Auth Routes (No self-registration)
router.post('/auth/login', login);
router.post('/auth/forgot-password', forgotPassword);

// Protected Routes
router.use(authenticate);

router.get('/auth/me', getMe);
router.get('/dashboard/stats', getDashboardStats);

// Visitors & Cards (Read for all authenticated, scoped for Host; Write for Admin & Front Desk Officer)
router.get('/visitors', listVisitors);
router.get('/visitors/export', exportVisitorsCsv);
router.post('/visitors/check-in', requireRole('Admin', 'Front Desk Officer'), checkInVisitor);
router.patch('/visitors/:id/check-out', requireRole('Admin', 'Front Desk Officer'), checkOutVisitor);
router.delete('/visitors/:id', requireRole('Admin'), deleteVisitor);

router.get('/cards', listCards);
router.delete('/cards/:id', requireRole('Admin'), deleteOfficeCard);

// Floors & Offices (Read for all authenticated; Write for Admin only)
router.get('/floors', listFloors);
router.get('/offices', listOffices);
router.post('/offices', requireRole('Admin'), createOffice);
router.patch('/offices/:id', requireRole('Admin'), updateOffice);
router.delete('/offices/:id', requireRole('Admin'), deleteOffice);
router.post('/offices/:id/cards', requireRole('Admin'), addOfficeCards);

// Users (Admin only)
router.get('/users', requireRole('Admin'), listUsers);
router.post('/users', requireRole('Admin'), createUser);
router.patch('/users/:id', requireRole('Admin'), updateUser);
router.post('/users/:id/reset-password', requireRole('Admin'), resetUserPassword);
router.delete('/users/:id', requireRole('Admin'), deleteUser);

export default router;
