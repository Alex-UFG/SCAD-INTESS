/**Estado que devuelven las server actions (mensaje ya traducido en el servidor); se consumen con useFormAction */
export type ActionState = {
  success?: boolean;
  errors?: Record<string, string[]>;
  message?: string;
};
