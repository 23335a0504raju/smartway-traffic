import { Badge, Button, Card, Page } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const ProfilePage = () => {
  const { user, access, signOut } = useAuth();
  const roleLabel = { admin: 'Administrator', operator: 'Operator', viewer: 'Viewer' }[access.role] || 'User';

  // Safe destructuring with fallbacks for common Google OAuth fields
  const { user_metadata } = user || {};
  const { full_name, name, avatar_url, picture, photo_url, email: metaEmail } = user_metadata || {};

  const displayName = full_name || name || 'User';
  // Check multiple common fields for the avatar
  const displayImage = avatar_url || picture || photo_url;
  const displayEmail = user?.email || metaEmail;

  return (
    <Page title="My profile">
      <Card className="max-w-md p-6">
        <div className="flex items-center gap-4">
          {displayImage
            ? <img src={displayImage} alt="" referrerPolicy="no-referrer" className="h-14 w-14 rounded-full object-cover" />
            : <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-lg font-semibold">{displayName[0]}</span>}
          <div className="min-w-0">
            <div className="truncate font-semibold">{displayName}</div>
            <div className="truncate text-sm text-muted">{displayEmail}</div>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-sm">
          <span className="text-muted">Role</span><Badge>{roleLabel}</Badge>
        </div>
        <Button variant="danger" className="mt-5 w-full" onClick={signOut}>Sign out</Button>
      </Card>
    </Page>
  );
};

export default ProfilePage;
