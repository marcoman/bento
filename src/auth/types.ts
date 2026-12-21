export type Role = 'admin' | 'user';

export type AuthUser = {
  id: string;
  username: string;
  role: Role;
};

export type PublicUser = AuthUser & {
  createdAt: string;
  updatedAt: string;
  loginCount: number;
};
