import { requireAdmin } from '../../../shared/admin.mjs';
import { Router } from 'express';
import { discountSchema } from '../validators/discount.validator.js';
import {
  checkPromotion,
  createPromotion,
  deletePromotion,
  getPromotion,
  getPromotionStats,
  listPromotions,
  updatePromotion
} from '../controllers/promotion.controller.js';
import { validate } from '../middlewares/validate.js';
import { promotionSchema, promotionUpdateSchema } from '../validators/promotion.validator.js';

const router = Router();

router.post('/preview', validate(discountSchema), checkPromotion);
router.get('/', listPromotions);
router.get('/stats', getPromotionStats);
router.get('/:id', getPromotion);
router.post('/', requireAdmin, validate(promotionSchema), createPromotion);
router.put('/:id', requireAdmin, validate(promotionUpdateSchema, { partial: true }), updatePromotion);
router.delete('/:id', requireAdmin, deletePromotion);

export default router;
