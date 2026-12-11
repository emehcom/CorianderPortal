import { useRef, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../utils/getErrorMessage';
import '../../profile-avatar.css';

interface Props {
  fullName: string;
  profilePicture?: string | null;
  className: string;
}

export default function ProfileAvatar({ fullName, profilePicture, className }: Props) {
  const { refresh } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const upload = async (file?: File) => {
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 700 * 1024) {
      setError('Profile picture must be 700 KB or smaller.');
      return;
    }

    setBusy(true);
    try {
      const profileImage = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string'
          ? resolve(reader.result)
          : reject(new Error('Could not read the selected image.'));
        reader.onerror = () => reject(new Error('Could not read the selected image.'));
        reader.readAsDataURL(file);
      });
      await api.patch('/auth/profile-picture', { profilePicture: profileImage });
      await refresh();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return <span className="profile-avatar-control">
    <button
      type="button"
      className={`profile-avatar ${className}`}
      aria-label={`Upload profile picture for ${fullName}`}
      title={busy ? 'Uploading profile picture…' : 'Click to upload or change your profile picture'}
      disabled={busy}
      onClick={() => inputRef.current?.click()}
    >
      {profilePicture
        ? <img src={profilePicture} alt="" />
        : fullName.charAt(0)}
    </button>
    <input
      ref={inputRef}
      className="profile-avatar-input"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      aria-label="Choose a profile picture"
      onChange={(event) => void upload(event.target.files?.[0])}
    />
    {error && <span className="profile-avatar-error" role="alert">{error}</span>}
  </span>;
}
