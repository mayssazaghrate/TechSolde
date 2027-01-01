import { requireAdmin } from '../../../shared/admin.mjs';
import { Router } from 'express';
import { discountSchema } from '../validators/discount.validator.js';
import {
  previewCoupon,
  redeemCoupon,
  createCoupon,
  deleteCoupon,
  getCoupon,
  listCoupons,
  updateCoupon
} from '../controllers/coupon.controller.js';
import { validate } from '../middlewares/validate.js';
import { couponSchema, couponUpdateSchema } from '../validators/coupon.validator.js';

const router = Router();

router.post('/preview', validate(discountSchema), previewCoupon);
router.post('/redeem', requireAdmin, validate(discountSchema), redeemCoupon);
router.get('/', listCoupons);
router.get('/:id', getCoupon);
router.post('/', requireAdmin, validate(couponSchema), createCoupon);
router.put('/:id', requireAdmin, validate(couponUpdateSchema, { partial: true }), updateCoupon);
router.delete('/:id', requireAdmin, deleteCoupon);

export default router;
