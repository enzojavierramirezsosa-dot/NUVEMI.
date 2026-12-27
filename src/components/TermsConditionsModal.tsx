import React, { useEffect } from 'react';
import { CheckCircle2, FileText, X } from 'lucide-react';

interface TermsConditionsModalProps {
  isOpen: boolean;
  accepted?: boolean;
  onAccept?: () => void;
  onClose: () => void;
}

export const TermsConditionsModal: React.FC<TermsConditionsModalProps> = ({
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
      aria-labelledby="terms-conditions-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 shrink-0 bg-[#100F1A]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#C084FC] shrink-0" />
            <div className="min-w-0">
              <h2
                id="terms-conditions-title"
                className="text-sm sm:text-base font-bold text-white leading-snug"
              >
                NUVEMI — TÉRMINOS Y CONDICIONES
              </h2>
              <p className="text-xs text-slate-400">
                Versión 1.0 · En vigor: 5 de diciembre de 2026 · Responsable: Enzo Javier Ramírez Sosa
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Términos y Condiciones"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6 text-sm text-slate-300 leading-relaxed">
          <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 text-xs space-y-1 text-slate-300">
            <p>
              <span className="font-semibold text-white">Versión:</span> 1.0
            </p>
            <p>
              <span className="font-semibold text-white">Fecha de entrada en vigor:</span>{' '}
              5 de diciembre de 2026
            </p>
            <p>
              <span className="font-semibold text-white">Responsable de la plataforma:</span>{' '}
              Enzo Javier Ramírez Sosa
            </p>
          </div>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              1. ACEPTACIÓN DE LOS TÉRMINOS
            </h3>
            <p>
              El presente documento establece los Términos y Condiciones que regulan
              el acceso y utilización de Nuvemi.
            </p>
            <p>
              Al acceder, registrarse o utilizar la plataforma, el usuario declara que
              ha leído, comprendido y aceptado las condiciones establecidas en este
              documento.
            </p>
            <p>
              La aceptación de estos términos constituye un acuerdo entre el usuario y
              el responsable de Nuvemi.
            </p>
            <p>
              Si el usuario no está de acuerdo con alguna de estas condiciones, deberá
              abstenerse de utilizar la plataforma.
            </p>
            <p>
              La utilización de Nuvemi estará sujeta a estos términos y a las
              disposiciones legales aplicables.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">2. REQUISITOS DE USO</h3>
            <p>Para utilizar Nuvemi, el usuario deberá:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Proporcionar información veraz durante el registro.</li>
              <li>Utilizar la plataforma de manera legal y responsable.</li>
              <li>Respetar los derechos de otros usuarios.</li>
              <li>Cumplir las disposiciones de este documento.</li>
              <li>No utilizar el servicio para actividades fraudulentas o ilegales.</li>
            </ul>
            <p>
              El usuario declara que tiene capacidad legal para aceptar estos términos
              o que cuenta con la autorización que corresponda conforme a la
              legislación aplicable.
            </p>
            <p>
              La Administración podrá establecer requisitos adicionales de acceso cuando
              sean necesarios por razones legales, técnicas o de seguridad.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              3. RESPONSABILIDAD DE LAS CUENTAS
            </h3>
            <p>
              Cada usuario será responsable de las actividades realizadas mediante su
              cuenta, sin perjuicio de las circunstancias que puedan excluir o
              modificar dicha responsabilidad conforme a la legislación aplicable.
            </p>
            <p>
              El usuario deberá proteger sus credenciales y evitar accesos no
              autorizados.
            </p>
            <p>Queda prohibido:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Acceder a cuentas de terceros sin autorización.</li>
              <li>Compartir credenciales con fines fraudulentos.</li>
              <li>Crear cuentas para suplantar identidades.</li>
              <li>Utilizar identidades falsas para perjudicar a otros usuarios.</li>
              <li>Manipular los mecanismos de autenticación.</li>
              <li>Crear cuentas mediante procedimientos automatizados abusivos.</li>
              <li>Utilizar cuentas ajenas sin consentimiento.</li>
            </ul>
            <p>
              Si el usuario detecta un acceso no autorizado, deberá comunicarlo a la
              Administración mediante los canales oficiales.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              4. USO PERMITIDO DE LA PLATAFORMA
            </h3>
            <p>
              El usuario se compromete a utilizar Nuvemi exclusivamente para fines
              legítimos.
            </p>
            <p>El acceso a la plataforma no concede autorización para:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Interferir con su infraestructura.</li>
              <li>Alterar su funcionamiento.</li>
              <li>Acceder a información restringida.</li>
              <li>Manipular sistemas internos.</li>
              <li>Obtener información de otros usuarios sin autorización.</li>
              <li>Realizar actividades que comprometan la seguridad.</li>
              <li>Utilizar el servicio para perjudicar a la Administración o a terceros.</li>
            </ul>
            <p>
              La Administración podrá adoptar medidas razonables para prevenir usos
              indebidos.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              5. ACTIVIDADES PROHIBIDAS
            </h3>
            <p>Está estrictamente prohibido utilizar Nuvemi para:</p>
            <ol className="list-decimal pl-5 space-y-1 text-slate-300">
              <li>Realizar actividades ilegales.</li>
              <li>Distribuir contenido relacionado con la explotación sexual de menores.</li>
              <li>Amenazar, acosar o intimidar a otras personas.</li>
              <li>Suplantar identidades.</li>
              <li>Realizar estafas o fraudes.</li>
              <li>Distribuir malware o programas maliciosos.</li>
              <li>Obtener información privada mediante métodos no autorizados.</li>
              <li>Manipular artificialmente las interacciones.</li>
              <li>Realizar ataques contra la infraestructura tecnológica.</li>
              <li>Vulnerar derechos de propiedad intelectual.</li>
              <li>Promover actividades fraudulentas.</li>
              <li>Evadir restricciones o sanciones aplicadas por la Administración.</li>
              <li>
                Utilizar la plataforma para actividades que comprometan la seguridad de
                otros usuarios.
              </li>
              <li>Realizar cualquier otra actividad contraria a la legislación aplicable.</li>
            </ol>
            <p>
              La lista anterior no es exhaustiva. La Administración podrá intervenir
              ante otras conductas que representen un riesgo para el servicio o sus
              usuarios.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              6. CONDUCTA Y RESPETO ENTRE USUARIOS
            </h3>
            <p>Todos los usuarios deberán mantener un comportamiento respetuoso.</p>
            <p>No se permitirá:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Acoso sistemático.</li>
              <li>Amenazas.</li>
              <li>Intimidación.</li>
              <li>Discriminación ilícita.</li>
              <li>Hostigamiento.</li>
              <li>Difusión no autorizada de información privada.</li>
              <li>Campañas de persecución contra otros usuarios.</li>
              <li>Manipulación de denuncias para perjudicar a terceros.</li>
            </ul>
            <p>
              La Administración podrá intervenir cuando una conducta afecte la
              convivencia o seguridad de la comunidad.
            </p>
            <p>
              Las diferencias de opinión no justifican amenazas, agresiones ni
              comportamientos abusivos.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              7. CONTENIDO Y RESPONSABILIDAD DE PUBLICACIÓN
            </h3>
            <p>
              El usuario será responsable del contenido que publique, transmita o
              comparta mediante Nuvemi.
            </p>
            <p>
              El usuario declara que dispone de los derechos, permisos o autorizaciones
              necesarios para utilizar dicho contenido.
            </p>
            <p>
              La Administración no reclama automáticamente la propiedad de las creaciones
              originales de los usuarios.
            </p>
            <p>
              No obstante, el usuario concede a Nuvemi una autorización no
              exclusiva, gratuita y limitada a las finalidades de funcionamiento del
              servicio para alojar, almacenar, reproducir técnicamente y mostrar el
              contenido que haya decidido publicar.
            </p>
            <p>
              Esta autorización no implica una transferencia de titularidad ni permite
              explotar comercialmente las creaciones del usuario para finalidades ajenas
              al servicio sin autorización o base legal correspondiente.
            </p>
            <p>
              El usuario podrá eliminar su contenido mediante las herramientas
              disponibles, sin perjuicio de las obligaciones legales de conservación y de
              las copias técnicas o de seguridad que deban mantenerse temporalmente.
            </p>
            <p>
              La Administración podrá retirar contenido cuando existan motivos
              razonables para considerar que infringe estos términos o derechos de
              terceros.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              8. PROPIEDAD INTELECTUAL
            </h3>
            <p>
              Todos los derechos de propiedad intelectual correspondientes a los
              elementos originales de Nuvemi pertenecen a sus respectivos titulares.
            </p>
            <p>Esto puede incluir:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Nombre comercial.</li>
              <li>Identidad visual.</li>
              <li>Logotipos.</li>
              <li>Elementos gráficos originales.</li>
              <li>Diseño propio.</li>
              <li>Software.</li>
              <li>Código fuente.</li>
              <li>Documentación.</li>
              <li>Elementos distintivos de la plataforma.</li>
            </ul>
            <p>
              Ninguna disposición de estos términos concede al usuario derechos de
              propiedad sobre dichos elementos.
            </p>
            <p>
              Queda prohibido copiar, reproducir, modificar, distribuir o explotar
              comercialmente elementos protegidos de Nuvemi sin autorización
              correspondiente.
            </p>
            <p>
              Asimismo, los usuarios deberán respetar los derechos de autor de terceros.
            </p>
            <p>
              La utilización de Nuvemi no concede derechos para distribuir obras
              protegidas sin autorización o sin que exista una excepción legal
              aplicable.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              9. PROHIBICIÓN DE EXPLOTACIÓN NO AUTORIZADA
            </h3>
            <p>El usuario no podrá:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Revender el acceso a Nuvemi sin autorización.</li>
              <li>Comercializar cuentas ajenas.</li>
              <li>Vender o transferir distintivos oficiales.</li>
              <li>Utilizar la marca para aparentar asociaciones inexistentes.</li>
              <li>Crear servicios fraudulentos que aparenten ser oficiales.</li>
              <li>
                Utilizar los recursos de la plataforma para actividades comerciales
                ilícitas.
              </li>
            </ul>
            <p>
              Cualquier autorización comercial deberá ser otorgada expresamente por el
              titular correspondiente.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              10. VERIFICACIONES Y REPRESENTACIÓN
            </h3>
            <p>
              Los distintivos, identificaciones o verificaciones otorgados por
              Nuvemi no conceden inmunidad frente a estos términos.
            </p>
            <p>
              Ninguna verificación representa una autorización para incumplir las
              normas de la plataforma.
            </p>
            <p>
              La Administración podrá retirar una verificación cuando existan motivos
              justificados, como falsificación, suplantación, información engañosa o
              incumplimiento de los requisitos correspondientes.
            </p>
            <p>
              Los distintivos no constituyen necesariamente garantías comerciales,
              financieras, profesionales o personales.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              11. MODERACIÓN Y CUMPLIMIENTO
            </h3>
            <p>
              La Administración se reserva el derecho de adoptar medidas razonables para
              mantener la integridad y seguridad de Nuvemi.
            </p>
            <p>Las medidas podrán incluir:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Advertencias.</li>
              <li>Restricciones de determinadas actividades.</li>
              <li>Retirada de contenido.</li>
              <li>Limitaciones temporales.</li>
              <li>Suspensión de cuentas.</li>
              <li>Cancelación de cuentas.</li>
              <li>Retirada de verificaciones.</li>
            </ul>
            <p>
              Las medidas deberán guardar una relación razonable con la infracción y las
              circunstancias del caso.
            </p>
            <p>
              La Administración podrá actuar inmediatamente cuando exista un riesgo grave
              o urgente para la seguridad, los derechos de terceros o la integridad del
              servicio.
            </p>
            <p>
              Siempre que resulte razonable y legalmente posible, el usuario podrá
              recibir información sobre las medidas adoptadas.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              12. SUSPENSIÓN Y CANCELACIÓN
            </h3>
            <p>La Administración podrá suspender o cancelar una cuenta cuando:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>El usuario incumpla estos términos.</li>
              <li>Se detecten actividades fraudulentas.</li>
              <li>Exista suplantación de identidad.</li>
              <li>Se produzcan infracciones graves o reiteradas.</li>
              <li>Se comprometa la seguridad de la plataforma.</li>
              <li>Existan obligaciones legales que requieran restringir el acceso.</li>
              <li>Se utilice el servicio para perjudicar a terceros.</li>
            </ul>
            <p>
              La suspensión podrá ser temporal o permanente, según la gravedad de la
              situación.
            </p>
            <p>
              La Administración procurará actuar de manera razonable y no arbitraria.
            </p>
            <p>
              La suspensión o cancelación no elimina las obligaciones legales que
              correspondan al usuario.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              13. LIMITACIÓN DE GARANTÍAS
            </h3>
            <p>
              Nuvemi se proporciona conforme a las condiciones técnicas y operativas
              disponibles en cada momento.
            </p>
            <p>
              La Administración no garantiza que el servicio esté libre de errores,
              interrupciones o fallos técnicos.
            </p>
            <p>
              Tampoco garantiza que todas las funcionalidades estén disponibles
              permanentemente.
            </p>
            <p>
              La Administración podrá realizar modificaciones, mantenimientos y
              actualizaciones cuando resulte necesario.
            </p>
            <p>
              Ninguna disposición de esta sección elimina las garantías o derechos que
              sean irrenunciables conforme a la legislación aplicable.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              14. LIMITACIÓN DE RESPONSABILIDAD
            </h3>
            <p>
              La Administración no será responsable por daños derivados exclusivamente
              de circunstancias ajenas a su control razonable, incluyendo fallos
              externos, interrupciones generales de infraestructura o actos ilícitos de
              terceros que no pueda razonablemente evitar.
            </p>
            <p>
              Los usuarios serán responsables de sus propias acciones y del contenido
              que publiquen.
            </p>
            <p>
              La Administración no garantiza la exactitud, legitimidad o veracidad de
              todas las declaraciones realizadas por los usuarios.
            </p>
            <p>
              La presente disposición no excluye responsabilidades derivadas de dolo,
              culpa cuando corresponda legalmente, incumplimiento de obligaciones legales
              ni aquellas que no puedan limitarse por ley.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              15. SERVICIOS Y ELEMENTOS DE TERCEROS
            </h3>
            <p>
              Nuvemi podrá utilizar servicios, tecnologías o componentes
              proporcionados por terceros.
            </p>
            <p>
              El uso de dichos componentes podrá estar sujeto a licencias y condiciones
              independientes.
            </p>
            <p>
              La Administración no garantiza el funcionamiento permanente de servicios
              externos que no controle.
            </p>
            <p>
              La presencia de contenido o enlaces externos no implica necesariamente
              respaldo, aprobación o asociación oficial.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              16. MODIFICACIONES DEL SERVICIO
            </h3>
            <p>
              La Administración podrá modificar, actualizar, limitar o retirar
              elementos de Nuvemi por motivos técnicos, operativos, legales o de
              seguridad.
            </p>
            <p>
              Cuando una modificación afecte significativamente las condiciones de
              utilización, se procurará comunicarla mediante mecanismos razonables.
            </p>
            <p>
              La Administración no estará obligada a mantener indefinidamente una
              característica determinada, salvo que exista una obligación legal o
              contractual aplicable.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              17. MODIFICACIONES DE LOS TÉRMINOS
            </h3>
            <p>
              Estos Términos y Condiciones podrán actualizarse cuando resulte necesario.
            </p>
            <p>
              La nueva versión deberá identificar su fecha de actualización.
            </p>
            <p>
              Las modificaciones importantes podrán comunicarse mediante avisos dentro de
              la plataforma u otros medios adecuados.
            </p>
            <p>
              Cuando la legislación exija aceptación expresa de una modificación, la
              Administración deberá obtenerla.
            </p>
            <p>
              El usuario podrá dejar de utilizar Nuvemi si no está de acuerdo con las
              nuevas condiciones, sin perjuicio de las obligaciones pendientes que
              correspondan.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              18. TERMINACIÓN DE LA RELACIÓN
            </h3>
            <p>El usuario podrá dejar de utilizar Nuvemi cuando lo desee.</p>
            <p>
              La Administración podrá terminar la prestación del servicio a una cuenta
              cuando existan motivos legales, técnicos, operativos o relacionados con el
              incumplimiento de estos términos.
            </p>
            <p>
              La terminación no afectará las obligaciones que deban mantenerse por
              disposición legal o por su naturaleza.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">19. FUERZA MAYOR</h3>
            <p>
              La Administración no será responsable por retrasos o interrupciones
              ocasionados por acontecimientos extraordinarios que escapen razonablemente
              a su control.
            </p>
            <p>
              Entre ellos podrán encontrarse desastres naturales, conflictos,
              interrupciones generalizadas de servicios esenciales, medidas
              gubernamentales y otros acontecimientos equivalentes.
            </p>
            <p>
              Esta disposición no excluye obligaciones que legalmente no puedan ser
              excluidas.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              20. LEGISLACIÓN APLICABLE
            </h3>
            <p>
              Estos Términos y Condiciones se regirán por la legislación de la
              República del Paraguay, cuando corresponda.
            </p>
            <p>
              La aplicación de estas disposiciones deberá respetar las normas
              imperativas de protección al consumidor, protección de datos, propiedad
              intelectual y demás derechos reconocidos legalmente.
            </p>
            <p>
              Las controversias podrán intentar resolverse mediante comunicación directa
              con la Administración.
            </p>
            <p>
              Si no se alcanza una solución, las partes podrán recurrir a las
              autoridades y mecanismos legales competentes.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">21. DIVISIBILIDAD</h3>
            <p>
              Si alguna disposición de este documento fuera declarada inválida o
              inaplicable, las restantes disposiciones conservarán su validez en la
              medida permitida por la legislación.
            </p>
            <p>
              La disposición afectada podrá interpretarse o sustituirse de manera que se
              preserve, en lo posible, su finalidad legítima.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">22. NO RENUNCIA</h3>
            <p>
              La falta de ejercicio inmediato de un derecho por parte de la
              Administración no constituirá una renuncia a dicho derecho.
            </p>
            <p>
              Asimismo, ninguna disposición de estos términos deberá interpretarse como
              una renuncia del usuario a derechos que legalmente le correspondan.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">23. CONTACTO OFICIAL</h3>
            <p>
              Para consultas, reclamaciones o comunicaciones relacionadas con estos
              Términos y Condiciones, el usuario podrá utilizar los canales oficiales de
              contacto de Nuvemi.
            </p>
            <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 space-y-1 text-xs">
              <p>
                <span className="font-semibold text-white">Correo electrónico:</span>{' '}
                <a
                  href="mailto:enzojavierramirezsosa@gmail.com"
                  className="text-[#C084FC] hover:underline"
                >
                  enzojavierramirezsosa@gmail.com
                </a>
              </p>
              <p>
                <span className="font-semibold text-white">
                  Titular o responsable legal:
                </span>{' '}
                Enzo Javier Ramírez Sosa
              </p>
              <p>
                <span className="font-semibold text-white">Domicilio:</span>{' '}
                República del Paraguay.
              </p>
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-white">
              24. ACEPTACIÓN FINAL
            </h3>
            <p>
              El uso de Nuvemi implica la aceptación de los presentes Términos y
              Condiciones, de acuerdo con los mecanismos de consentimiento habilitados y
              la legislación aplicable.
            </p>
            <p>
              El usuario se compromete a respetar las disposiciones aquí establecidas y a
              utilizar la plataforma de manera legal y responsable.
            </p>
            <p>
              Nuvemi se reserva el ejercicio de los derechos que le correspondan
              conforme a la legislación vigente.
            </p>
            <p className="pt-2 font-semibold text-[#C084FC]">
              NUVEMI — Documento oficial de Términos y Condiciones de uso.
            </p>
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 bg-[#100F1A] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            {accepted && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Términos aceptados (v1.0)</span>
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
