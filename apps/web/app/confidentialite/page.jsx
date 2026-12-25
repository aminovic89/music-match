import Link from 'next/link';
import Logo from '../components/Logo';
import { focusRing } from '../components/Button';
import { CONTACT_EMAIL, CONTROLLER_NAME } from './contact';

export const metadata = {
  title: 'Confidentialité — Music Match',
  description: 'Les données que Music Match utilise, pourquoi, combien de temps, et comment les supprimer.',
};

// À tenir à jour avec le code : chaque phrase décrit un comportement réel de
// l'API (services/purge.js, middleware/activity.js, routes/users.js).

function Block({ title, children }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold tracking-tight text-fg">{title}</h2>
      {children}
    </section>
  );
}

const Missing = ({ children }) => <strong className="text-danger">[À compléter : {children}]</strong>;

const DATA = [
  ['Ton compte', 'Email, mot de passe (stocké haché, donc illisible), prénom, âge.', 'Créer ton compte et te connecter.'],
  ['Ton profil', 'Ville, photo, ce que tu cherches, genre et genre recherché. Ville, photo et genres sont facultatifs.', 'Te présenter à des personnes compatibles.'],
  ['Ta musique', 'Les titres que tu choisis, et les artistes, genres et ambiances qui en sont déduits.', 'Calculer la compatibilité.'],
  ['Tes échanges', 'Likes, matchs et messages.', 'Faire fonctionner les matchs et le chat.'],
  ['La sécurité', 'Personnes bloquées, signalements envoyés, et ton adresse IP pendant une heure au plus lors d’une connexion ou d’une inscription.', 'Protéger les membres et empêcher les tentatives de piratage.'],
  ['L’usage', 'Les jours où tu ouvres l’app. Ni pages vues, ni publicité.', 'Savoir si l’app est utile.'],
];

const PROVIDERS = [
  ['Vercel', 'site web et photos de profil'],
  ['Render', 'serveur de l’application'],
  ['Neon', 'base de données'],
  ['Brevo', 'envoi des emails'],
  ['Spotify, ReccoBeats et Last.fm', 'recherche et analyse des titres, sans information sur toi'],
];

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background px-4 py-8 sm:px-6 sm:py-12">
      <header className="mx-auto w-full max-w-2xl">
        <Link href="/" aria-label="Music Match — accueil" className={`inline-flex rounded-xl p-1 ${focusRing}`}>
          <Logo />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-col gap-10 py-8 text-base leading-relaxed text-muted">
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl font-semibold tracking-tight text-balance text-fg">Confidentialité</h1>
          <p>
            Music Match est en version bêta et réservé aux 18 ans et plus. Voici ce que nous faisons de tes données.
            Nous ne les vendons pas et n&apos;affichons pas de publicité.
          </p>
        </div>

        <Block title="Ce que nous utilisons, et pourquoi">
          <dl className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-surface">
            {DATA.map(([name, what, why]) => (
              <div key={name} className="flex flex-col gap-1 p-4">
                <dt className="font-semibold text-fg">{name}</dt>
                <dd>{what}</dd>
                <dd className="text-sm">À quoi ça sert : {why}</dd>
              </div>
            ))}
          </dl>
          <p>
            Ton genre et celui que tu recherches peuvent révéler ton orientation sexuelle. Ils sont facultatifs : tu
            peux les laisser vides ou les effacer à tout moment depuis ton profil.
          </p>
        </Block>

        <Block title="Ce que les autres voient">
          <p>
            Prénom, âge, ville, photo, compatibilité, artistes et ambiances. Ton email, ton genre et la liste complète
            de tes titres ne sont pas montrés aux autres membres.
          </p>
        </Block>

        <Block title="Qui nous aide à faire tourner l’app">
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {PROVIDERS.map(([name, role]) => (
              <li key={name}>
                <span className="font-medium text-fg">{name}</span> : {role}
              </li>
            ))}
          </ul>
          <p>Certains de ces services peuvent traiter des données hors de l&apos;Union européenne.</p>
        </Block>

        <Block title="Combien de temps">
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            <li>Les messages expirent 24 h après leur envoi, puis sont supprimés de notre base.</li>
            <li>Le reste est gardé tant que ton compte existe.</li>
            <li>Si tu supprimes ton compte, tout est effacé immédiatement de l&apos;application.</li>
            <li>Les signalements sont conservés, sans lien avec ton compte supprimé.</li>
          </ul>
        </Block>

        <Block title="Sur ton appareil">
          <p>
            Nous enregistrons seulement ce qui te garde connecté. Aucun cookie publicitaire ni outil de suivi.
          </p>
        </Block>

        <Block title="Tes droits">
          <p>
            Tu peux corriger tes informations et supprimer ton compte depuis{' '}
            <Link href="/profile" className={`rounded font-medium text-accent-text underline underline-offset-2 ${focusRing}`}>
              ton profil
            </Link>
            . Pour obtenir une copie de tes données ou t&apos;opposer à leur utilisation, écris-nous. Tu peux aussi
            saisir la CNIL (cnil.fr).
          </p>
        </Block>

        <Block title="Nous contacter">
          <p>
            Responsable des données : {CONTROLLER_NAME || <Missing>nom du responsable</Missing>}
            <br />
            Email :{' '}
            {CONTACT_EMAIL ? (
              <a href={`mailto:${CONTACT_EMAIL}`} className={`rounded font-medium text-accent-text underline underline-offset-2 ${focusRing}`}>
                {CONTACT_EMAIL}
              </a>
            ) : (
              <Missing>adresse de contact</Missing>
            )}
          </p>
        </Block>
      </main>
    </div>
  );
}
