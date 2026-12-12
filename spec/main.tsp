import "@typespec/http";
import "@typespec/openapi";
import "@typespec/json-schema";

using TypeSpec.Http;
using TypeSpec.OpenAPI;
using TypeSpec.JsonSchema;

@service(#{ title: "Календарь звонков" })
namespace CallCalendar;

@doc("Идентификатор типа звонка, который задаёт Владелец: строчные латинские буквы, цифры и дефисы между ними.")
@minLength(1)
@maxLength(64)
@pattern("^[a-z0-9]+(-[a-z0-9]+)*$")
scalar CallTypeId extends string;

@minLength(1)
@maxLength(100)
scalar ShortText extends string;

@minValue(1)
@maxValue(480)
scalar DurationMinutes extends int32;

@format("email")
@maxLength(254)
scalar GuestEmail extends string;

@doc("Момент в формате RFC 3339 с указанием смещения. В ответах используется часовой пояс сервиса.")
scalar Timestamp extends offsetDateTime;

@jsonSchema
model CreateCallType {
  @doc("Внешние пробелы удаляются до проверки. Уникален среди типов звонков.")
  id: CallTypeId;
  @doc("Внешние пробелы удаляются до проверки.")
  title: ShortText;
  description?: string;
  durationMinutes: DurationMinutes;
}

model CallType {
  ...CreateCallType;
}

model Profile {
  @minLength(1)
  name: string;
  description?: string;
}

model Slot {
  start: Timestamp;
  end: Timestamp;
}

@jsonSchema
model CreateBooking {
  callTypeId: CallTypeId;
  start: Timestamp;
  @doc("Внешние пробелы удаляются до проверки.")
  guestName: ShortText;
  @doc("Внешние пробелы удаляются до проверки.")
  guestEmail: GuestEmail;
}

model BookingConfirmation extends Slot {
  callTypeId: CallTypeId;
}

model OwnerBooking extends BookingConfirmation {
  guestName: ShortText;
  guestEmail: GuestEmail;
}

model FieldError {
  field: string;
  message: string;
}

model ErrorPayload<Code extends string> {
  code: Code;
  @doc("Понятное пользователю сообщение на русском языке.")
  message: string;
}

model ErrorBody<Code extends string> {
  error: ErrorPayload<Code>;
}

@error
model HttpError<Status extends int32, Code extends string> {
  @statusCode status: Status;
  @body body: ErrorBody<Code>;
}

alias InvalidJson = HttpError<400, "INVALID_JSON">;
alias CallTypeNotFound = HttpError<404, "CALL_TYPE_NOT_FOUND">;
alias CallTypeExists = HttpError<409, "CALL_TYPE_EXISTS">;
alias SlotTaken = HttpError<409, "SLOT_TAKEN">;
alias BookingRejected = HttpError<422,
  "SLOT_STARTED" | "SLOT_OUTSIDE_WINDOW" |
  "SLOT_OUTSIDE_WORKING_HOURS" | "SLOT_OFF_GRID"
>;
alias InternalError = HttpError<500, "INTERNAL_ERROR">;

@error
model ValidationFailed {
  @statusCode status: 422;
  @body body: {
    error: {
      ...ErrorPayload<"VALIDATION_FAILED">;
      details?: FieldError[];
    };
  };
}

@doc("Ошибка диспетчеризации неизвестного маршрута API.")
model RouteNotFound extends HttpError<404, "ROUTE_NOT_FOUND"> {}

@doc("Ошибка диспетчеризации неподдерживаемого метода на известном маршруте API.")
model MethodNotAllowed extends HttpError<405, "METHOD_NOT_ALLOWED"> {
  @header("Allow") allow: string;
}

model CreatedCallType {
  @statusCode status: 201;
  @header("Location")
  @doc("Путь /api/public/call-types/{callTypeId} созданного типа звонка.")
  location: string;
  @body body: CallType;
}

model CreatedBooking {
  @statusCode status: 201;
  @body body: BookingConfirmation;
}

@operationId("listOwnerCallTypes")
@route("/api/owner/call-types")
@get
op listOwnerCallTypes(): CallType[] | InternalError;

@operationId("createCallType")
@route("/api/owner/call-types")
@post
op createCallType(@body body: CreateCallType):
  CreatedCallType | InvalidJson | CallTypeExists | ValidationFailed | InternalError;

@operationId("listOwnerBookings")
@route("/api/owner/bookings")
@get
@doc("Записи с end > now в порядке возрастания start. Конец рассчитывается по длительности типа звонка.")
op listOwnerBookings(): OwnerBooking[] | InternalError;

@operationId("listPublicCallTypes")
@route("/api/public/call-types")
@get
op listPublicCallTypes(): CallType[] | InternalError;

@operationId("getPublicCallType")
@route("/api/public/call-types/{callTypeId}")
@get
op getPublicCallType(@path callTypeId: CallTypeId): CallType | CallTypeNotFound | InternalError;

@operationId("listSlots")
@route("/api/public/call-types/{callTypeId}/slots")
@get
@doc("Свободные слоты в текущем окне, в порядке возрастания start.")
op listSlots(@path callTypeId: CallTypeId): Slot[] | CallTypeNotFound | InternalError;

@operationId("createBooking")
@route("/api/public/bookings")
@post
@doc("Проверяет актуальность слота. Проверка пересечений и создание записи атомарны.")
op createBooking(@body body: CreateBooking):
  CreatedBooking | InvalidJson | CallTypeNotFound | SlotTaken | ValidationFailed | BookingRejected | InternalError;

@operationId("getPublicProfile")
@route("/api/public/profile")
@get
op getPublicProfile(): Profile | InternalError;
