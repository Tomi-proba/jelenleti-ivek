import NextAuth from "next-auth";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import { isAdminEmail } from "@/lib/admin";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    MicrosoftEntraID({
      clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
      clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
      issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
    }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async jwt({ token, profile }) {
      if (profile) {
        // "oid" (object id) is the stable per-tenant identifier Microsoft issues for the account.
        token.oid = (profile.oid as string | undefined) ?? token.sub;
      }
      return token;
    },
    async session({ session, token }) {
      const userId = (token.oid as string | undefined) ?? token.sub ?? "";
      session.user.id = userId;
      session.user.isAdmin = isAdminEmail(session.user.email);
      return session;
    },
  },
  pages: {
    signIn: "/bejelentkezes",
  },
});
