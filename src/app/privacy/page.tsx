import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PRIVACY_NOTICE_VERSION } from "@/lib/privacy-notice";

export const metadata: Metadata = {
  title: "Privacy Notice",
  description:
    "How Unitech Hydropower Company Limited collects, uses, publishes and protects information submitted through this website.",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="font-heading text-xl font-bold text-brand-blue md:text-2xl">{title}</h2>
      <div className="mt-4 space-y-4 text-base leading-relaxed text-brand-slate">{children}</div>
    </section>
  );
}

const list = "list-disc space-y-2 pl-6";

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 px-8 pb-24 pt-24 md:px-20 md:pt-28">
      <div className="max-w-3xl">
        <h1 className="font-heading text-3xl font-bold text-brand-blue md:text-4xl">Privacy Notice</h1>
        <p className="mt-4 text-sm text-steel">
          Version {PRIVACY_NOTICE_VERSION} · Effective 13 December 2026
        </p>
        <p className="mt-6 text-base leading-relaxed text-brand-slate">
          This notice explains what information this website collects, why, who can see it, how long it is kept
          and what you can ask us to do with it. It applies to unitechhydropower.com.np and unitechhydropower.com.
        </p>

        <Section title="1. Who we are">
          <p>
            Unitech Hydropower Company Limited (Reg. No. 127161/071/072, PAN 602422574), Lalitpur-01, Kupondole,
            Lalitpur Metropolitan City, Nepal, is responsible for the information described here.
          </p>
          <p>
            Privacy questions and requests: email unitechhydropower@gmail.com with &ldquo;Privacy request&rdquo; in the
            subject, or call 01-4106123.
          </p>
        </Section>

        <Section title="2. Shareholder search">
          <p>Anyone can search the shareholder directory by the beginning of a name. A result shows only:</p>
          <ul className={list}>
            <li>
              <strong>Name.</strong> Names come from the company&apos;s shareholder register and are listed with the
              company&apos;s authorisation, whether or not the shareholder has used this website.
            </li>
            <li>
              <strong>Address and contact number.</strong> Shown only if the shareholder submitted the form below,
              separately agreed to publication, and company staff approved the submission. Otherwise these show as
              &ldquo;Not provided&rdquo;.
            </li>
          </ul>
          <p>
            Share quantities, amounts and identity numbers are never shown in search. Anything shown publicly can be
            copied by other visitors, and we cannot recall copies made before it was removed.
          </p>
          <p>
            We do not keep a record of the names you search for. Our hosting provider&apos;s technical logs may briefly
            contain the search text as part of the page address. Those logs are deleted automatically within 7 days.
          </p>
        </Section>

        <Section title="3. Shareholder details form">
          <p>Shareholders can submit details for the company to review and complete its records:</p>
          <ul className={list}>
            <li>Name, address and contact number</li>
            <li>Citizenship certificate number, National ID (NID) number and DMAT/BOID number</li>
            <li>Date of birth (AD)</li>
            <li>Number of shares (optional)</li>
            <li>Your consent choices and the time you gave them</li>
          </ul>
          <p>
            <strong>Why:</strong> to verify that a submission belongs to a shareholder, match it to the company
            register, and keep shareholder records accurate and contactable. Submitting the form does not by itself
            prove identity, establish ownership or change the official share register.
          </p>
          <p>
            <strong>Consent:</strong> processing these details requires your consent, given with the form. Publishing
            your address and contact number is a separate, optional choice.
          </p>
          <p>
            <strong>Protection:</strong> citizenship, NID and DMAT numbers, date of birth and share figures are stored
            encrypted, and only authorised company staff can view them.
          </p>
        </Section>

        <Section title="4. Contact form and newsletter">
          <p>
            The contact form collects your name, email address, organisation (optional), subject and message. The
            newsletter sign-up collects your email address. Both are sent by email to the company inbox so we can
            reply or add you to our mailing list. This website does not store them in its database.
          </p>
          <p>Please do not send identity numbers through the contact form.</p>
        </Section>

        <Section title="5. Technical information and cookies">
          <ul className={list}>
            <li>
              To prevent abuse, we record your IP address together with a count of recent form submissions and
              searches. These records are deleted automatically within 2 days.
            </li>
            <li>
              This website does not use analytics, advertising or tracking cookies. The only cookie it sets is a login cookie
              for company staff who sign in to the admin area. Our hosting provider may add a strictly necessary
              security cookie to protect the site from automated abuse.
            </li>
          </ul>
        </Section>

        <Section title="6. Who can see your information">
          <ul className={list}>
            <li>Authorised company staff who manage shareholder records and enquiries.</li>
            <li>
              Service providers that run this website for us, only to provide their service: Cloudflare (website
              hosting), Neon (database, hosted on Amazon Web Services in the United States) and Resend (email
              delivery, United States).
            </li>
            <li>Authorities, where the law requires us to share it.</li>
          </ul>
          <p>
            This means your information, including identity details submitted on the shareholder form, is stored and
            processed outside Nepal. Identity numbers and date of birth are encrypted before they are stored.
          </p>
          <p>We do not sell your information or use it for advertising.</p>
        </Section>

        <Section title="7. How long we keep it">
          <ul className={list}>
            <li>
              Approved shareholder submissions: while you remain a shareholder. When you tell us you are no longer one,
              or ask us to delete it, we delete it within 30 days unless the law requires us to keep it.
            </li>
            <li>
              Rejected or duplicate submissions: deleted within 90 days of review.
            </li>
            <li>Contact and newsletter emails: as long as needed to reply, or until you unsubscribe.</li>
          </ul>
        </Section>

        <Section title="8. Your choices">
          <p>You can ask us to:</p>
          <ul className={list}>
            <li>correct details you submitted, or how your name appears in the directory;</li>
            <li>stop publishing your address and contact number (withdrawing publication consent);</li>
            <li>delete a submission, where we are not required to keep it;</li>
            <li>tell you what information we hold about you from this website.</li>
          </ul>
          <p>
            Contact us using the details in section 1. We may need to verify your identity before acting. We respond within 30 days.
          </p>
          <p>
            Corrections to the official share register itself follow the company&apos;s register procedures, not this
            website.
          </p>
        </Section>

        <Section title="9. Legal basis">
          <p>
            We collect personal information only with your consent and for the purposes described here, as required by
            the laws of Nepal, including the Individual Privacy Act, 2075 (2018).
          </p>
        </Section>

        <Section title="10. Changes to this notice">
          <p>
            If we change how we use shareholder information, we will update this page and its version number. Consent
            given on the shareholder form is recorded against the version shown at the time.
          </p>
        </Section>

        <p className="mt-12">
          <Link href="/form" className="text-sm font-semibold text-brand-blue underline-offset-4 hover:underline">
            Go to shareholder services
          </Link>
        </p>
      </div>
    </main>
  );
}
