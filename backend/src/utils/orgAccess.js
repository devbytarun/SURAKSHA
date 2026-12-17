import { Organization, OrganizationMembership } from '../models/Organization.js';

export async function assertOrgMember(user, organizationId, allowedMemberRoles = null) {
  const org = await Organization.findOne({ id: organizationId }).lean();
  if (!org) {
    const err = new Error('Organization not found.');
    err.status = 404;
    throw err;
  }
  if (user.role === 'ADMIN') return org;

  const query = {
    organization_id: organizationId,
    profile_id: user.id,
    status: 'ACTIVE',
  };
  if (allowedMemberRoles && allowedMemberRoles.length > 0) {
    query.member_role = { $in: allowedMemberRoles };
  }
  const membership = await OrganizationMembership.findOne(query).lean();
  if (!membership) {
    const err = new Error(
      `Cross-organization access denied: user does not hold active permission inside "${org.name}".`
    );
    err.status = 403;
    throw err;
  }
  return org;
}

export function assertOrgVerified(org) {
  if (org.verification_status !== 'VERIFIED') {
    const err = new Error(
      `Organization "${org.name}" is "${org.verification_status}". Only VERIFIED organizations can execute relief operations.`
    );
    err.status = 403;
    throw err;
  }
}
