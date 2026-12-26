import { Router } from 'express';
import { AppError } from '../../lib/errors.js';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validateBody, validateQuery } from '../../middlewares/validate.js';
import {
  adminAuditLogsQuerySchema,
  adminUpdateUserStatusSchema,
  adminUsersQuerySchema,
  partnerHotelReportQuerySchema,
  partnerOccupancyQuerySchema,
  type AdminAuditLogsQuery,
  type AdminUpdateUserStatusBody,
  type AdminUsersQuery,
  type PartnerHotelReportQuery,
  type PartnerOccupancyQuery,
} from './reports.schema.js';
import {
  getAdminAnalyticsOverview,
  getAdminBookingFinance,
  getPartnerOccupancyReport,
  getPartnerOverviewReport,
  getPartnerPaymentsReport,
  listAdminAuditLogs,
  listAdminUsers,
  updateAdminUserStatus,
} from './reports.service.js';

export const reportsRouter = Router();

reportsRouter.get(
  '/partner/reports/occupancy',
  requireAuth,
  requireRole('PARTNER'),
  validateQuery(partnerOccupancyQuerySchema),
  async (req, res) => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }
    const query = req.query as unknown as PartnerOccupancyQuery;
    const report = await getPartnerOccupancyReport(req.user.id, query);
    res.status(200).json(report);
  },
);

reportsRouter.get(
  '/partner/reports/payments',
  requireAuth,
  requireRole('PARTNER'),
  validateQuery(partnerHotelReportQuerySchema),
  async (req, res) => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }
    const query = req.query as unknown as PartnerHotelReportQuery;
    const report = await getPartnerPaymentsReport(req.user.id, query);
    res.status(200).json(report);
  },
);

reportsRouter.get(
  '/partner/reports/overview',
  requireAuth,
  requireRole('PARTNER'),
  validateQuery(partnerHotelReportQuerySchema),
  async (req, res) => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }
    const query = req.query as unknown as PartnerHotelReportQuery;
    const report = await getPartnerOverviewReport(req.user.id, query);
    res.status(200).json(report);
  },
);

reportsRouter.get(
  '/admin/audit-logs',
  requireAuth,
  requireRole('ADMIN'),
  validateQuery(adminAuditLogsQuerySchema),
  async (req, res) => {
    const query = req.query as unknown as AdminAuditLogsQuery;
    const logs = await listAdminAuditLogs(query);
    res.status(200).json(logs);
  },
);

reportsRouter.get(
  '/admin/analytics/overview',
  requireAuth,
  requireRole('ADMIN'),
  async (_req, res) => {
    const data = await getAdminAnalyticsOverview();
    res.status(200).json(data);
  },
);

reportsRouter.get(
  '/admin/bookings/:bookingCode/finance',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res) => {
    const bookingCode = String(req.params.bookingCode ?? '');
    if (!bookingCode.trim()) {
      throw new AppError(400, 'INVALID_BOOKING_CODE', 'Booking code is required');
    }
    const data = await getAdminBookingFinance(bookingCode);
    res.status(200).json(data);
  },
);

reportsRouter.get(
  '/admin/users',
  requireAuth,
  requireRole('ADMIN'),
  validateQuery(adminUsersQuerySchema),
  async (req, res) => {
    const query = req.query as unknown as AdminUsersQuery;
    const data = await listAdminUsers(query);
    res.status(200).json(data);
  },
);

reportsRouter.patch(
  '/admin/users/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  validateBody(adminUpdateUserStatusSchema),
  async (req, res) => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }
    let targetUserId: bigint;
    try {
      targetUserId = BigInt(String(req.params.id));
    } catch {
      throw new AppError(400, 'INVALID_USER_ID', 'Invalid user id');
    }
    const body = req.body as AdminUpdateUserStatusBody;
    const updated = await updateAdminUserStatus(req.user.id, targetUserId, body.isActive);
    res.status(200).json(updated);
  },
);
