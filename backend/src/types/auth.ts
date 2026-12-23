/** Shape of the authenticated user attached to Express requests. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}
