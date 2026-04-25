import React, { useEffect, useState } from 'react';
import Notification from './Notification';
import { subscribeToasts, getToasts, ToastOptions } from '../utils/toast';

export const NotificationManager: React.FC = () => {
  const [toastsList, setToastsList] = useState<ToastOptions[]>(getToasts());

  useEffect(() => {
    return subscribeToasts(setToastsList);
  }, []);

  return (
    <>
      {toastsList.map((t, index) => (
        <Notification
          key={t.id}
          id={t.id}
          index={index}
          message={t.message}
          type={t.type}
        />
      ))}
    </>
  );
};

export default NotificationManager;
