import type { Company } from '../company';
import type { Hired } from '../staff/team';
import type { Factory } from '../production/factory';
import type { LedgerEntry } from '../economy';
import type { ActiveOrder } from '../economy/orders';
import type { GameEvent } from '../events';
import type { OfficeState } from '../office';
import type { Product } from '../production';
import type { Skills } from '../skills';
import type { Employee } from '../staff';
import type { Inventory, Supplier } from '../supply';
import type { Branch } from '../branch';
import type { Loan } from '../growth';
import type { MarketState } from '../market';
import type { MarketingState } from '../marketing';
import type { ResearchState } from '../research';
import type { TaskBoard } from '../tasks';

export interface GameSave {
  schemaVersion: 1;
  id: string;
  updatedAt: string;
  day: number;
  company: Company;
  ledger: LedgerEntry[];
  skills: Skills;
  employees: Employee[];
  suppliers: Supplier[];
  inventory: Inventory;
  products: Product[];
  reputation: number;
  office: OfficeState;
  events: GameEvent[];
  /** Этап 4. В старых сохранениях этих полей нет. */
  order?: ActiveOrder | null;
  /** Этап 5. */
  team?: Hired[];
  factory?: Factory;
  takenOffers?: string[];
  /** Этап 7: рынок, филиал, задания, маркетинг, исследования, кредиты. В старых сохранениях этих полей нет. */
  market?: MarketState;
  branch?: Branch | null;
  tasks?: TaskBoard;
  marketing?: MarketingState;
  research?: ResearchState;
  loans?: Loan[];
  holdings?: string[];
  decisions: { day: number; description: string }[];
}

/** UI работает только с этим интерфейсом; хранилище (локальное, Appwrite) заменяемо. */
export interface SaveRepository {
  list(): Promise<GameSave[]>;
  load(id: string): Promise<GameSave | null>;
  save(game: GameSave): Promise<void>;
  remove(id: string): Promise<void>;
}
