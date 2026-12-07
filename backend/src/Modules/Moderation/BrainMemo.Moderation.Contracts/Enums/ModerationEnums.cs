namespace BrainMemo.Moderation.Contracts.Enums;

public enum ReportSource
{
    User = 0,
    Ai = 1,
}

public enum ReportTargetType
{
    Course = 0,
    Comment = 1,
}

public enum ReportStatus
{
    Pending = 0,
    Accepted = 1,
    Rejected = 2,
}

public enum EvidenceKind
{
    Image = 0,
    Link = 1,
}

public enum SanctionType
{
    CommentDelete = 0,
    CourseHide = 1,
    AccountLockTemporary = 2,
    AccountLockPermanent = 3,
    CoursePermanentDelete = 4,
}

public enum SanctionTargetType
{
    Comment = 0,
    Course = 1,
    User = 2,
}

public enum LiftKind
{
    Manual = 0,
    Expired = 1,
}

public enum AuditActorType
{
    Admin = 0,
    System = 1,
}

public enum AuditAction
{
    ReportAccepted = 0,
    ReportRejected = 1,
    CommentDeleted = 2,
    CommentRestored = 3,
    CourseHidden = 4,
    CourseRestored = 5,
    CoursePermanentlyDeleted = 6,
    AccountLockedTemporary = 7,
    AccountLockedPermanent = 8,
    AccountUnlocked = 9,
    CoursePublishApproved = 10,
    CoursePublishRejected = 11,
    AdminRoleGranted = 12,
    AdminRoleRevoked = 13,
    CourseUnpublished = 14,
}

public enum AuditObjectType
{
    Report = 0,
    Course = 1,
    Comment = 2,
    User = 3,
}

public static class ModerationEnumFormattingExtensions
{
    public static string ToCanonicalCode(this AuditAction action) => action switch
    {
        AuditAction.ReportAccepted => "REPORT_ACCEPTED",
        AuditAction.ReportRejected => "REPORT_REJECTED",
        AuditAction.CommentDeleted => "COMMENT_DELETED",
        AuditAction.CommentRestored => "COMMENT_RESTORED",
        AuditAction.CourseHidden => "COURSE_HIDDEN",
        AuditAction.CourseRestored => "COURSE_RESTORED",
        AuditAction.CoursePermanentlyDeleted => "COURSE_PERMANENTLY_DELETED",
        AuditAction.AccountLockedTemporary => "ACCOUNT_LOCKED_TEMPORARY",
        AuditAction.AccountLockedPermanent => "ACCOUNT_LOCKED_PERMANENT",
        AuditAction.AccountUnlocked => "ACCOUNT_UNLOCKED",
        AuditAction.CoursePublishApproved => "COURSE_PUBLISH_APPROVED",
        AuditAction.CoursePublishRejected => "COURSE_PUBLISH_REJECTED",
        AuditAction.AdminRoleGranted => "ADMIN_ROLE_GRANTED",
        AuditAction.AdminRoleRevoked => "ADMIN_ROLE_REVOKED",
        AuditAction.CourseUnpublished => "COURSE_UNPUBLISHED",
        _ => "REPORT_ACCEPTED",
    };

    public static string ToCanonicalCode(this SanctionType sanctionType) => sanctionType switch
    {
        SanctionType.CommentDelete => "COMMENT_DELETE",
        SanctionType.CourseHide => "COURSE_HIDE",
        SanctionType.AccountLockTemporary => "ACCOUNT_LOCK_TEMPORARY",
        SanctionType.AccountLockPermanent => "ACCOUNT_LOCK_PERMANENT",
        SanctionType.CoursePermanentDelete => "COURSE_PERMANENT_DELETE",
        _ => "COMMENT_DELETE",
    };

    public static string ToCanonicalCode(this SanctionTargetType targetType) => targetType switch
    {
        SanctionTargetType.Comment => "COMMENT",
        SanctionTargetType.Course => "COURSE",
        SanctionTargetType.User => "USER",
        _ => "USER",
    };
}
