import React, { useEffect } from 'react';
import { CheckCircle2, Shield, X } from 'lucide-react';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  accepted?: boolean;
  onAccept?: () => void;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  accepted = false,
  onAccept,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 shrink-0 bg-[#100F1A]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-[#C084FC] shrink-0" />
            <div className="min-w-0">
              <h2
                id="privacy-policy-title"
                className="text-sm sm:text-base font-bold text-white leading-snug"
              >
                NUVEMI — POLÍTICA DE PRIVACIDAD
              </h2>
              <p className="text-xs text-slate-400">
                Versión 1.0 — 5 de diciembre de 2026
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Política de Privacidad"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6 text-sm text-slate-300 leading-relaxed">
          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">1. Introducción</h3>
            <p>
              En Nuvemi respetamos la privacidad de nuestros usuarios y
              reconocemos la importancia de proteger su información personal.
            </p>
            <p>
              Esta Política de Privacidad explica qué información puede
              recopilarse cuando una persona utiliza Nuvemi, para qué se
              utiliza, cómo se almacena y qué opciones tiene el usuario respecto a
              sus datos.
            </p>
            <p>
              Al utilizar la aplicación, el usuario acepta las prácticas de
              tratamiento descritas en esta política, en la medida permitida por
              la legislación aplicable.
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="text-base font-bold text-white">
              2. Información que podemos recopilar
            </h3>
            <p>
              Para proporcionar las funcionalidades de Nuvemi, podemos tratar
              diferentes tipos de información.
            </p>

            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-[#C084FC]">
                2.1. Información de registro
              </h4>
              <p>Puede incluir:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                <li>Dirección de correo electrónico.</li>
                <li>Identificador de cuenta.</li>
                <li>Nombre asociado al perfil.</li>
                <li>Información proporcionada mediante el inicio de sesión con Google.</li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-[#C084FC]">
                2.2. Información del perfil
              </h4>
              <p>Puede incluir:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                <li>Nombre visible.</li>
                <li>Nombre de usuario.</li>
                <li>Fotografía o avatar.</li>
                <li>Biografía.</li>
                <li>Anime favorito.</li>
                <li>Género favorito.</li>
                <li>Fecha de creación de la cuenta.</li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-[#C084FC]">
                2.3. Información de actividad
              </h4>
              <p>
                Podemos tratar información relacionada con el uso de la
                aplicación, como:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                <li>Publicaciones creadas.</li>
                <li>Comentarios realizados.</li>
                <li>Me gusta y reacciones.</li>
                <li>Cuentas seguidas.</li>
                <li>Publicaciones guardadas.</li>
                <li>Hashtags e intereses seleccionados.</li>
                <li>Preferencias de personalización.</li>
                <li>Información de notificaciones.</li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-[#C084FC]">
                2.4. Información de la biblioteca
              </h4>
              <p>
                La aplicación puede almacenar información relacionada con la
                biblioteca personal del usuario, como:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                <li>Títulos añadidos.</li>
                <li>Autores.</li>
                <li>Géneros.</li>
                <li>Progreso de lectura.</li>
                <li>Páginas y notas personales.</li>
                <li>Materiales importados.</li>
                <li>Preferencias del lector.</li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-[#C084FC]">
                2.5. Información técnica
              </h4>
              <p>
                Podemos tratar información técnica necesaria para el
                funcionamiento y seguridad de la aplicación, como identificadores
                de cuenta, registros de operaciones y datos relacionados con
                errores técnicos.
              </p>
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              3. Finalidad del tratamiento de datos
            </h3>
            <p>La información recopilada podrá utilizarse para:</p>
            <ol className="list-decimal pl-5 space-y-1 text-slate-300">
              <li>Permitir el registro y acceso a Nuvemi.</li>
              <li>Crear y administrar perfiles.</li>
              <li>Mostrar publicaciones de la comunidad.</li>
              <li>Permitir comentarios, reacciones y seguimientos.</li>
              <li>Organizar la biblioteca personal.</li>
              <li>Guardar el progreso de lectura.</li>
              <li>Gestionar preferencias y configuraciones.</li>
              <li>Mostrar notificaciones.</li>
              <li>Administrar verificaciones.</li>
              <li>Prevenir fraudes y accesos no autorizados.</li>
              <li>Corregir errores y mejorar el funcionamiento de la aplicación.</li>
              <li>Atender solicitudes y reclamaciones de los usuarios.</li>
            </ol>
            <p>
              Los datos no deberán utilizarse para finalidades incompatibles con
              aquellas para las que fueron recopilados, salvo que exista una base
              legal que lo permita.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              4. Almacenamiento de la información
            </h3>
            <p>
              Nuvemi utiliza servicios tecnológicos de Firebase para
              determinadas operaciones de autenticación, almacenamiento y gestión
              de información.
            </p>
            <p>
              Según la funcionalidad utilizada, los datos podrán almacenarse en:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Servicios de autenticación.</li>
              <li>Bases de datos de la aplicación.</li>
              <li>Almacenamiento de imágenes y archivos.</li>
              <li>Almacenamiento local del dispositivo o navegador.</li>
            </ul>
            <p>
              Algunas preferencias y datos de interacción pueden conservarse
              localmente, mientras que otros datos se almacenan en los servicios
              asociados a la cuenta.
            </p>
            <p>
              La ubicación y el tiempo de conservación de los datos dependerán de
              la infraestructura y de las necesidades legítimas del servicio.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              5. Información pública y privada
            </h3>
            <p>
              Nuvemi diferencia entre la información que el usuario decide
              compartir con la comunidad y aquella que utiliza para administrar su
              cuenta.
            </p>
            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-[#C084FC]">
                Información que puede ser pública
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                <li>Nombre visible.</li>
                <li>Nombre de usuario.</li>
                <li>Fotografía de perfil.</li>
                <li>Biografía.</li>
                <li>Publicaciones.</li>
                <li>Comentarios.</li>
                <li>Distintivos de verificación.</li>
                <li>Otras interacciones visibles dentro de la comunidad.</li>
              </ul>
            </div>
            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-[#C084FC]">
                Información que debe protegerse
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                <li>Dirección de correo electrónico.</li>
                <li>Credenciales de autenticación.</li>
                <li>Identificadores internos de seguridad.</li>
                <li>Información privada de la cuenta.</li>
                <li>Datos que no hayan sido destinados a su publicación.</li>
              </ul>
            </div>
            <p>
              La publicación de información en la comunidad implica que otros
              usuarios podrán visualizarla y, dependiendo de las funciones
              disponibles, conservar copias.
            </p>
            <p>
              Se recomienda no compartir información personal sensible en
              publicaciones públicas.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              6. Uso de servicios externos
            </h3>
            <p>
              Nuvemi puede utilizar proveedores externos para ofrecer sus
              funcionalidades.
            </p>
            <p>
              Entre ellos se encuentran los servicios de Firebase y la
              autenticación mediante Google.
            </p>
            <p>
              Estos proveedores pueden procesar información necesaria para prestar
              sus servicios, conforme a sus propias condiciones y políticas de
              privacidad.
            </p>
            <p>
              Nuvemi no controla todas las prácticas de privacidad de los
              proveedores externos.
            </p>
            <p>
              El usuario podrá consultar sus respectivas políticas para obtener
              información adicional.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              7. Protección de los datos
            </h3>
            <p>
              La Administración procurará implementar medidas razonables para
              proteger la información de los usuarios frente a:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Accesos no autorizados.</li>
              <li>Alteraciones indebidas.</li>
              <li>Pérdidas accidentales.</li>
              <li>Divulgaciones no autorizadas.</li>
              <li>Actividades fraudulentas.</li>
            </ul>
            <p>
              Sin embargo, ningún sistema digital puede garantizar una seguridad
              absoluta.
            </p>
            <p>
              Los usuarios también deberán proteger sus cuentas, dispositivos y
              credenciales de acceso.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              8. Compartición de información
            </h3>
            <p>
              Nuvemi no tiene como finalidad comercializar los datos personales
              de sus usuarios.
            </p>
            <p>
              La información podrá ser compartida o procesada cuando resulte
              necesario para:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Prestar las funcionalidades de la aplicación.</li>
              <li>Utilizar proveedores tecnológicos.</li>
              <li>Cumplir obligaciones legales.</li>
              <li>Responder a requerimientos legítimos de autoridades competentes.</li>
              <li>Proteger la seguridad de los usuarios y de la plataforma.</li>
              <li>Investigar actividades fraudulentas o infracciones graves.</li>
            </ul>
            <p>
              No se deberá compartir información personal de forma arbitraria o
              para finalidades incompatibles con esta política.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              9. Conservación de los datos
            </h3>
            <p>
              Los datos podrán conservarse mientras sean necesarios para
              proporcionar los servicios de Nuvemi y cumplir las finalidades
              descritas.
            </p>
            <p>
              Determinados registros podrán mantenerse durante períodos
              adicionales cuando sea necesario para cumplir obligaciones legales,
              resolver reclamaciones, prevenir fraudes o proteger la seguridad de
              la plataforma.
            </p>
            <p>
              La Administración procurará evitar la conservación innecesaria de
              información personal.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              10. Derechos del usuario
            </h3>
            <p>
              Los usuarios podrán ejercer los derechos que les reconozca la
              legislación aplicable.
            </p>
            <p>Entre ellos podrán encontrarse:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Derecho de acceso a sus datos.</li>
              <li>Derecho de rectificación.</li>
              <li>Derecho de actualización.</li>
              <li>Derecho de supresión.</li>
              <li>Derecho de oposición al tratamiento.</li>
              <li>Derecho de portabilidad, cuando corresponda.</li>
            </ul>
            <p>
              Las solicitudes podrán presentarse mediante los canales oficiales de
              contacto de Nuvemi.
            </p>
            <p>
              La Administración podrá solicitar información razonable para
              comprobar la identidad del solicitante y evitar que terceros accedan
              a datos ajenos.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              11. Eliminación de cuentas y datos
            </h3>
            <p>
              El usuario podrá solicitar la eliminación de su cuenta mediante los
              mecanismos que Nuvemi habilite.
            </p>
            <p>
              La eliminación podrá implicar la supresión de información asociada
              al perfil, biblioteca y actividad de la cuenta, según las
              condiciones técnicas y legales aplicables.
            </p>
            <p>
              Determinados registros podrán conservarse cuando exista una
              obligación legal o una razón legítima de seguridad.
            </p>
            <p>
              Las publicaciones que hayan sido copiadas, capturadas o conservadas
              por otros usuarios podrían permanecer fuera del control de
              Nuvemi.
            </p>
            <p>
              La Administración informará sobre los mecanismos disponibles para
              solicitar la eliminación de datos.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              12. Privacidad de menores de edad
            </h3>
            <p>
              Nuvemi no deberá utilizarse para publicar contenido de
              explotación, abuso o carácter sexual que involucre a menores de
              edad.
            </p>
            <p>
              Los usuarios deberán respetar las disposiciones legales relativas a
              la edad, capacidad y protección de menores.
            </p>
            <p>
              Cuando corresponda, la Administración podrá adoptar medidas para
              proteger a usuarios menores de edad y restringir contenido o
              actividades inapropiadas.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              13. Cambios en esta política
            </h3>
            <p>
              La Administración podrá modificar esta Política de Privacidad cuando
              existan cambios en la aplicación, sus servicios, sus proveedores o
              las obligaciones legales aplicables.
            </p>
            <p>
              Las modificaciones importantes podrán comunicarse mediante avisos
              dentro de Nuvemi.
            </p>
            <p>
              La fecha de actualización permitirá identificar la versión vigente.
            </p>
            <p>
              Cuando corresponda, se solicitará el consentimiento adicional
              exigido por la legislación.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              14. Contacto y solicitudes de privacidad
            </h3>
            <p>
              Para realizar consultas, ejercer derechos o comunicar problemas
              relacionados con la privacidad, los usuarios podrán comunicarse
              mediante los canales oficiales.
            </p>
            <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 space-y-1 text-xs">
              <p>
                <span className="font-semibold text-white">
                  Correo electrónico:
                </span>{' '}
                <a
                  href="mailto:enzojavierramirezsosa@gmail.com"
                  className="text-[#C084FC] hover:underline"
                >
                  enzojavierramirezsosa@gmail.com
                </a>
              </p>
              <p>
                <span className="font-semibold text-white">
                  Responsable del tratamiento:
                </span>{' '}
                Enzo Javier Ramírez Sosa
              </p>
              <p>
                <span className="font-semibold text-white">
                  País de referencia:
                </span>{' '}
                República del Paraguay.
              </p>
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              15. Disposición final
            </h3>
            <p>
              Nuvemi reconoce que la privacidad es una parte importante de la
              confianza entre la plataforma y su comunidad.
            </p>
            <p>
              La Administración procurará tratar la información personal de manera
              responsable, transparente y conforme a las disposiciones legales
              aplicables.
            </p>
            <p className="pt-2 font-semibold text-[#C084FC]">
              Nuvemi — Tu comunidad, tu biblioteca y tu privacidad.
            </p>
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 bg-[#100F1A] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            {accepted && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Política aceptada (v1.0)</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            {onAccept && !accepted ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-slate-200 font-semibold text-sm transition-colors"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAccept();
                    onClose();
                  }}
                  className="min-h-[42px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white font-bold text-sm inline-flex items-center gap-1.5 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Aceptar</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white font-bold text-sm transition-colors"
              >
                {accepted ? 'Cerrar' : 'Entendido'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
