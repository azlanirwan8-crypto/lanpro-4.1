import type { AuthenticatedRequest } from "../types/express";
import { userRepository } from "../repositories/user.repository";

export async function kunciPenugasanPemanggil(
  req: AuthenticatedRequest
): Promise<string[]> {
  const jwtUser = req.user;
  const idMentah = jwtUser?.id || jwtUser?.uid;
  const baris = idMentah ? await userRepository.findByIdOrUid(String(idMentah)) : null;
  return Array.from(
    new Set(
      [jwtUser?.id, jwtUser?.uid, jwtUser?.email, baris?.id, baris?.uid, baris?.email]
        .filter((nilai) => typeof nilai === "string" && String(nilai).trim() !== "")
        .map((nilai) => String(nilai).trim())
    )
  );
}
