import { Router } from 'express';
import { optionalAuth, requireAuth } from '../middlewares/auth.js';
import {
  getCollection,
  postCollection,
  deleteCollectionItem,
  patchWishlistItem,
  patchLibraryItem,
} from '../controllers/collectionsController.js';
import {
  downloadLibraryPackage,
  getLibraryPackages,
} from '../controllers/gamePackagesController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(optionalAuth);
for (const type of ['cart', 'wishlist']) {
  router.get(`/${type}`, getCollection(type));
  router.post(`/${type}`, postCollection(type));
  router.delete(`/${type}/:gameId`, deleteCollectionItem(type));
}
// A biblioteca só pode ser consultada ou atualizada quanto ao registro de execução.
// Não existe POST /library: a inclusão ocorre exclusivamente em placeOrder().
router.get('/library', requireAuth, getCollection('library'));
// Instaladores dos jogos comprados: a lista e o download do pacote.
router.get('/library/packages', requireAuth, asyncHandler(getLibraryPackages));
router.get('/library/:gameId/package', requireAuth, asyncHandler(downloadLibraryPackage));
router.patch('/library/:gameId', requireAuth, patchLibraryItem);
router.patch('/wishlist/:gameId', patchWishlistItem);

export default router;
