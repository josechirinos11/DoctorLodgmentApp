import React from 'react';
import FollowListScreen from '../../../src/modules/doctors/screens/FollowListScreen';

// Seguidores de un médico (F5.12). Deep link: doctorlodgment://medicos/<id>/seguidores.
export default function SeguidoresScreen() {
  return <FollowListScreen lista="seguidores" />;
}
