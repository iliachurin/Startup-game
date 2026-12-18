export type Position =
  | 'developer' | 'manager' | 'marketer' | 'accountant'
  | 'designer' | 'department_head' | 'sales';

export interface Employee {
  id: string;
  name: string;
  position: Position;
  departmentId: string | null;
  salary: number;
  efficiency: number;
}
