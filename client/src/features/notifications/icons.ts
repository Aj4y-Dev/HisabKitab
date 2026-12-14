import { ShieldAlert, CreditCard, Boxes, Landmark, UserPlus, Bell } from "lucide-react";
import type { IconComponent } from "@/types/common";
import type { NotificationCategory } from "./categories";

export const NOTIFICATION_TYPE_ICON: Record<NotificationCategory, IconComponent> = {
  security: ShieldAlert,
  billing: CreditCard,
  stock: Boxes,
  bills: Landmark,
  invites: UserPlus,
  system: Bell,
};
