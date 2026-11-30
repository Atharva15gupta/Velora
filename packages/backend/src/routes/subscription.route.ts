import { Router } from "express";
import {
  cancelSubscription,
  createCheckoutSession,
  getSuscriptionDetails,
  syncSubscription,
} from "../controllers/susbcription.controller";
import { verifyAuth } from "../middlewares/auth.middleware";

const route:Router = Router();

route.use(verifyAuth);

route.post('/billing/create-checkout', createCheckoutSession);
route.post('/sync-subscription', syncSubscription);
route.get("/details", getSuscriptionDetails);
route.post("/cancel", cancelSubscription);

export default route;