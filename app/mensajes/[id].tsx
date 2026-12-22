import React from 'react';
import RequiereSesion from '../../src/components/RequiereSesion';
import ConversationScreen from '../../src/modules/messages/screens/ConversationScreen';

// Conversación con un médico (F6.09). Deep link: doctorlodgment://mensajes/<id> (también el destino
// del push de chat, F6.10: `rutaPushChat(data)` de src/utils/chat.ts).
export default function ConversacionScreen() {
  return (
    <RequiereSesion>
      <ConversationScreen />
    </RequiereSesion>
  );
}
