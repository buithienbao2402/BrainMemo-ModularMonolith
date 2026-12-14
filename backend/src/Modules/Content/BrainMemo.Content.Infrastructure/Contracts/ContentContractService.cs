using BrainMemo.Content.Application.Abstractions;
using BrainMemo.Content.Contracts;
using BrainMemo.Content.Contracts.Dtos;
using BrainMemo.Content.Domain.Entities;
using BrainMemo.Content.Domain.Enums;
using BrainMemo.Content.Domain.Services;
using BrainMemo.Content.Infrastructure.Persistence.Converters;
using BrainMemo.Course.Contracts;
using BrainMemo.Course.Contracts.Dtos;
using BrainMemo.Course.Contracts.Enums;
using BrainMemo.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace BrainMemo.Content.Infrastructure.Contracts;

public class ContentContractService(
    IContentRepository contentRepository,
    ICourseContract courseContract,
    IQuizPasswordHasher? quizPasswordHasher = null) : IContentContract
{
    private readonly IQuizPasswordHasher _quizPasswordHasher = quizPasswordHasher ?? new Security.BCryptQuizPasswordHasher();
    public Result<ResourceAuthDto> AuthorizeResourceDownload(Guid resourceId, Guid? viewerUserId)
    {
        Resource? resource = contentRepository.GetResourceByIdAsync(resourceId).GetAwaiter().GetResult();
        if (resource is null || resource.IsDeleted)
        {
            return Result.Failure<ResourceAuthDto>(new Error("RESOURCE_NOT_FOUND", "Resource not found."));
        }

        Result<CourseAccessDto> accessResult = courseContract.GetCourseAccess(
            resource.CourseId,
            viewerUserId,
            AccessPurpose.Normal);

        if (accessResult.IsFailure || !accessResult.Value.Exists)
        {
            return Result.Failure<ResourceAuthDto>(new Error("COURSE_NOT_FOUND", "Course not found."));
        }

        if (accessResult.Value.EffectiveState == "DELETED" && !accessResult.Value.IsOwner)
        {
            return Result.Failure<ResourceAuthDto>(new Error("COURSE_NOT_FOUND", "Course not found."));
        }

        if (!accessResult.Value.IsOwner && !accessResult.Value.CanReadContent)
        {
            return Result.Failure<ResourceAuthDto>(new Error("FORBIDDEN", "Viewer is not authorized to download this resource."));
        }

        var dto = new ResourceAuthDto(
            resource.Id,
            resource.StorageKey,
            resource.ContentType,
            resource.SizeBytes,
            resource.OriginalFilename);

        return Result.Success(dto);
    }

    public Result<IReadOnlyList<ChapterInfoDto>> GetChapterInfo(IReadOnlyList<Guid> chapterIds)
    {
        var result = new List<ChapterInfoDto>();
        foreach (Guid id in chapterIds)
        {
            Chapter? c = contentRepository.GetChapterByIdAsync(id).GetAwaiter().GetResult();
            if (c is not null && !c.IsDeleted)
            {
                result.Add(new ChapterInfoDto(
                    c.Id,
                    c.CourseId,
                    c.Position,
                    c.Title,
                    c.Description,
                    c.Status.ToString().ToUpperInvariant(),
                    c.LastVersionNo,
                    c.PublishedVersionNo,
                    c.FirstPublishedAt,
                    c.LastPublishedAt));
            }
        }

        return Result.Success<IReadOnlyList<ChapterInfoDto>>(result);
    }

    public Result<IReadOnlyList<ChapterInfoDto>> ListPublishedChapters(Guid courseId)
    {
        IReadOnlyList<Chapter> chapters = contentRepository.ListChaptersByCourseIdAsync(courseId, includeDrafts: false)
            .GetAwaiter().GetResult();

        var result = chapters
            .OrderBy(c => c.Position)
            .Select(c => new ChapterInfoDto(
                c.Id,
                c.CourseId,
                c.Position,
                c.Title,
                c.Description,
                c.Status.ToString().ToUpperInvariant(),
                c.LastVersionNo,
                c.PublishedVersionNo,
                c.FirstPublishedAt,
                c.LastPublishedAt))
            .ToList();

        return Result.Success<IReadOnlyList<ChapterInfoDto>>(result);
    }

    public Result<int> CountPublishedChapters(Guid courseId)
    {
        IReadOnlyList<Chapter> chapters = contentRepository.ListChaptersByCourseIdAsync(courseId, includeDrafts: false)
            .GetAwaiter().GetResult();

        return Result.Success(chapters.Count);
    }

    public Result<PublishedChapterContentDto> GetPublishedChapterContent(Guid chapterId)
    {
        Chapter? chapter = contentRepository.GetChapterByIdAsync(chapterId).GetAwaiter().GetResult();
        if (chapter is null || chapter.IsDeleted || chapter.Status != ChapterStatus.Published)
        {
            return Result.Failure<PublishedChapterContentDto>(new Error("CHAPTER_NOT_FOUND", "Published chapter not found."));
        }

        IReadOnlyList<PublishedBlock> blocks = contentRepository.GetPublishedBlocksByChapterIdAsync(chapterId).GetAwaiter().GetResult();
        IReadOnlyList<Block> workingBlocks = contentRepository.GetBlocksByChapterIdAsync(chapterId).GetAwaiter().GetResult();
        Dictionary<Guid, Block> blockMap = workingBlocks.ToDictionary(b => b.Id);

        var blockRefs = blocks.OrderBy(b => b.Position)
            .Select(b => {
                blockMap.TryGetValue(b.BlockId, out Block? wb);
                return new PublishedBlockRef(
                    b.BlockId,
                    b.ChapterId,
                    BlockTypeValueConverter.ToDbString(b.BlockType),
                    b.Position,
                    b.ResourceId,
                    b.QuestionId,
                    b.VersionNo,
                    wb?.Title,
                    wb?.Body,
                    wb?.Flashcards);
            })
            .ToList();

        var dto = new PublishedChapterContentDto(
            chapter.Id,
            chapter.CourseId,
            chapter.PublishedVersionNo ?? chapter.LastVersionNo,
            chapter.Title,
            chapter.Description,
            blockRefs);

        return Result.Success(dto);
    }

    public Result<IReadOnlyList<PublishedBlockRef>> ListPublishedBlocks(Guid? courseId, Guid? chapterId, Guid? afterId, int limit)
    {
        int clampedLimit = Math.Clamp(limit <= 0 ? 50 : limit, 1, 50);
        IReadOnlyList<PublishedBlock> blocks = contentRepository.ListPublishedBlocksAsync(courseId, chapterId, afterId, clampedLimit).GetAwaiter().GetResult();

        var refs = blocks
            .Select(b => new PublishedBlockRef(
                b.BlockId,
                b.ChapterId,
                BlockTypeValueConverter.ToDbString(b.BlockType),
                b.Position,
                b.ResourceId,
                b.QuestionId,
                b.VersionNo))
            .ToList();

        return Result.Success<IReadOnlyList<PublishedBlockRef>>(refs);
    }

    public Result<PublishedBlockRef> GetPublishedBlock(Guid blockId)
    {
        PublishedBlock? block = contentRepository.GetPublishedBlockByIdAsync(blockId).GetAwaiter().GetResult();
        if (block is null)
        {
            return Result.Failure<PublishedBlockRef>(new Error("BLOCK_NOT_FOUND", "Published block not found."));
        }

        var dto = new PublishedBlockRef(
            block.BlockId,
            block.ChapterId,
            BlockTypeValueConverter.ToDbString(block.BlockType),
            block.Position,
            block.ResourceId,
            block.QuestionId,
            block.VersionNo);

        return Result.Success(dto);
    }

    public Result<IReadOnlyList<AssessableBlockDto>> GetAssessableBlocks(Guid courseId)
    {
        IReadOnlyList<Chapter> chapters = contentRepository.ListChaptersByCourseIdAsync(courseId, includeDrafts: false)
            .GetAwaiter().GetResult();

        var result = new List<AssessableBlockDto>();

        foreach (Chapter chapter in chapters)
        {
            IReadOnlyList<PublishedBlock> blocks = contentRepository.GetPublishedBlocksByChapterIdAsync(chapter.Id)
                .GetAwaiter().GetResult();
            IReadOnlyList<Block> workingBlocks = contentRepository.GetBlocksByChapterIdAsync(chapter.Id)
                .GetAwaiter().GetResult();
            var workingMap = workingBlocks.ToDictionary(w => w.Id);

            foreach (PublishedBlock b in blocks)
            {
                workingMap.TryGetValue(b.BlockId, out Block? wb);
                string blockTitle = !string.IsNullOrWhiteSpace(wb?.Title) ? wb.Title : chapter.Title;

                if (b.BlockType == BlockType.Quiz)
                {
                    IReadOnlyList<QuizQuestion> qq = contentRepository.GetQuizQuestionsAsync(b.BlockId).GetAwaiter().GetResult();
                    IReadOnlyList<QuizRandomRule> qr = contentRepository.GetQuizRandomRulesAsync(b.BlockId).GetAwaiter().GetResult();
                    decimal maxScore = qq.Sum(q => q.Points) + qr.Sum(r => r.PickCount * r.PointsEach);

                    result.Add(new AssessableBlockDto(
                        b.BlockId,
                        courseId,
                        chapter.Id,
                        "QUIZ",
                        blockTitle,
                        maxScore));
                }
                else if (b.BlockType == BlockType.Assignment)
                {
                    AssignmentConfig? ac = contentRepository.GetAssignmentConfigAsync(b.BlockId).GetAwaiter().GetResult();
                    if (ac is not null && ac.MaxPoints.HasValue && ac.MaxPoints.Value > 0)
                    {
                        result.Add(new AssessableBlockDto(
                            b.BlockId,
                            courseId,
                            chapter.Id,
                            "ASSIGNMENT",
                            blockTitle,
                            ac.MaxPoints.Value));
                    }
                }
            }
        }

        return Result.Success<IReadOnlyList<AssessableBlockDto>>(result);
    }

    public Result<AssessableBlockDto?> GetAssessableBlockById(Guid courseId, Guid blockId)
    {
        IReadOnlyList<Chapter> chapters = contentRepository.ListChaptersByCourseIdAsync(courseId, includeDrafts: true)
            .GetAwaiter().GetResult();

        foreach (Chapter chapter in chapters)
        {
            IReadOnlyList<Block> workingBlocks = contentRepository.GetBlocksByChapterIdAsync(chapter.Id)
                .GetAwaiter().GetResult();
            Block? wb = workingBlocks.FirstOrDefault(b => b.Id == blockId);
            if (wb is not null)
            {
                string title = !string.IsNullOrWhiteSpace(wb.Title) ? wb.Title : chapter.Title;
                if (wb.BlockType == BlockType.Quiz)
                {
                    IReadOnlyList<QuizQuestion> qq = contentRepository.GetQuizQuestionsAsync(wb.Id).GetAwaiter().GetResult();
                    IReadOnlyList<QuizRandomRule> qr = contentRepository.GetQuizRandomRulesAsync(wb.Id).GetAwaiter().GetResult();
                    decimal maxScore = qq.Sum(q => q.Points) + qr.Sum(r => r.PickCount * r.PointsEach);
                    return Result.Success<AssessableBlockDto?>(new AssessableBlockDto(wb.Id, courseId, chapter.Id, "QUIZ", title, maxScore));
                }
                if (wb.BlockType == BlockType.Assignment)
                {
                    AssignmentConfig? ac = contentRepository.GetAssignmentConfigAsync(wb.Id).GetAwaiter().GetResult();
                    decimal maxScore = ac?.MaxPoints ?? 10m;
                    return Result.Success<AssessableBlockDto?>(new AssessableBlockDto(wb.Id, courseId, chapter.Id, "ASSIGNMENT", title, maxScore));
                }
            }

            IReadOnlyList<PublishedBlock> pubBlocks = contentRepository.GetPublishedBlocksByChapterIdAsync(chapter.Id)
                .GetAwaiter().GetResult();
            PublishedBlock? pb = pubBlocks.FirstOrDefault(b => b.BlockId == blockId);
            if (pb is not null)
            {
                if (pb.BlockType == BlockType.Quiz)
                {
                    IReadOnlyList<QuizQuestion> qq = contentRepository.GetQuizQuestionsAsync(pb.BlockId).GetAwaiter().GetResult();
                    IReadOnlyList<QuizRandomRule> qr = contentRepository.GetQuizRandomRulesAsync(pb.BlockId).GetAwaiter().GetResult();
                    decimal maxScore = qq.Sum(q => q.Points) + qr.Sum(r => r.PickCount * r.PointsEach);
                    return Result.Success<AssessableBlockDto?>(new AssessableBlockDto(pb.BlockId, courseId, chapter.Id, "QUIZ", chapter.Title, maxScore));
                }
                if (pb.BlockType == BlockType.Assignment)
                {
                    AssignmentConfig? ac = contentRepository.GetAssignmentConfigAsync(pb.BlockId).GetAwaiter().GetResult();
                    decimal maxScore = ac?.MaxPoints ?? 10m;
                    return Result.Success<AssessableBlockDto?>(new AssessableBlockDto(pb.BlockId, courseId, chapter.Id, "ASSIGNMENT", chapter.Title, maxScore));
                }
            }
        }

        return Result.Success<AssessableBlockDto?>(null);
    }

    private static string FormatQuestionType(QuestionType type) => type switch
    {
        QuestionType.MultipleChoice => "MULTIPLE_CHOICE",
        QuestionType.TrueFalse => "TRUE_FALSE",
        QuestionType.FillBlank => "FILL_BLANK",
        QuestionType.Matching => "MATCHING",
        QuestionType.ShortEssay => "SHORT_ESSAY",
        QuestionType.Essay => "ESSAY",
        _ => type.ToString().ToUpperInvariant(),
    };

    public Result<QuizDefinitionDto> GetPublishedQuizDefinition(Guid quizBlockId)
    {
        QuizConfig? qc = contentRepository.GetQuizConfigAsync(quizBlockId).GetAwaiter().GetResult();
        if (qc is null)
        {
            return Result.Failure<QuizDefinitionDto>(new Error("QUIZ_NOT_FOUND", "Quiz not found."));
        }

        IReadOnlyList<QuizQuestion> qq = contentRepository.GetQuizQuestionsAsync(quizBlockId).GetAwaiter().GetResult();
        IReadOnlyList<QuizRandomRule> qr = contentRepository.GetQuizRandomRulesAsync(quizBlockId).GetAwaiter().GetResult();
        int questionCount = qq.Count + qr.Sum(r => r.PickCount);

        var dto = new QuizDefinitionDto(
            quizBlockId,
            qc.PassScore,
            !string.IsNullOrEmpty(qc.PasswordHash),
            BrainMemo.Content.Application.Common.ChapterDetailMapper.FormatQuizResultDisplay(qc.ResultDisplay),
            qc.TimeLimitMinutes,
            qc.MaxAttempts,
            qc.ShuffleQuestions,
            qc.ShuffleOptions,
            qc.AllowReview,
            questionCount,
            qc.OpenAt,
            qc.CloseAt);

        return Result.Success(dto);
    }

    public Result VerifyQuizPassword(Guid quizBlockId, string password)
    {
        QuizConfig? qc = contentRepository.GetQuizConfigAsync(quizBlockId).GetAwaiter().GetResult();
        if (qc is null)
        {
            return Result.Failure(new Error("QUIZ_NOT_FOUND", "Quiz not found."));
        }

        if (string.IsNullOrEmpty(qc.PasswordHash))
        {
            return Result.Success();
        }

        if (!_quizPasswordHasher.Verify(password, qc.PasswordHash))
        {
            return Result.Failure(new Error("QUIZ_PASSWORD_INVALID", "Mật khẩu bài thi không đúng."));
        }

        return Result.Success();
    }

    public Result<QuizExceptionDto?> GetQuizExceptions(Guid quizBlockId, Guid userId)
    {
        QuizException? exception = contentRepository.GetQuizExceptionAsync(quizBlockId, userId).GetAwaiter().GetResult();
        if (exception is null)
        {
            return Result.Success<QuizExceptionDto?>(null);
        }

        var dto = new QuizExceptionDto(
            exception.UserId,
            exception.ExtraMinutes,
            exception.ExtraAttempts,
            exception.ExtendedCloseAt,
            exception.Reason);

        return Result.Success<QuizExceptionDto?>(dto);
    }

    public Result<DrawnQuizDto> DrawQuizQuestions(Guid quizBlockId)
    {
        QuizConfig? qc = contentRepository.GetQuizConfigAsync(quizBlockId).GetAwaiter().GetResult();
        if (qc is null)
        {
            return Result.Failure<DrawnQuizDto>(new Error("QUIZ_NOT_FOUND", "Quiz not found."));
        }

        Guid? courseId = contentRepository.GetCourseIdByBlockIdAsync(quizBlockId).GetAwaiter().GetResult();
        if (!courseId.HasValue)
        {
            return Result.Failure<DrawnQuizDto>(new Error("QUIZ_NOT_FOUND", "Khóa học của bài thi không tồn tại."));
        }

        var drawnQuestionIds = new List<Guid>();

        // 1. Manual questions (cnt_quiz_question) ordered by position
        IReadOnlyList<QuizQuestion> manualQuestions = contentRepository.GetQuizQuestionsAsync(quizBlockId).GetAwaiter().GetResult();
        foreach (QuizQuestion mq in manualQuestions.OrderBy(q => q.Position))
        {
            Question? q = contentRepository.GetQuestionByIdAsync(mq.QuestionId).GetAwaiter().GetResult();
            if (q is not null && q.Status == QuestionStatus.Ready && !drawnQuestionIds.Contains(q.Id))
            {
                drawnQuestionIds.Add(q.Id);
            }
        }

        // 2. Random rules (cnt_quiz_random_rule) ordered by position
        IReadOnlyList<QuizRandomRule> rules = contentRepository.GetQuizRandomRulesAsync(quizBlockId).GetAwaiter().GetResult();
        foreach (QuizRandomRule rule in rules.OrderBy(r => r.Position))
        {
            IReadOnlyList<Question> candidateQuestions = contentRepository.GetReadyCandidateQuestionsAsync(
                courseId.Value,
                rule.FilterTag,
                rule.FilterDifficultyCode,
                rule.FilterQuestionType).GetAwaiter().GetResult();

            var pool = candidateQuestions.Where(q => !drawnQuestionIds.Contains(q.Id)).ToList();
            if (pool.Count < rule.PickCount)
            {
                return Result.Failure<DrawnQuizDto>(new Error("NOT_ENOUGH_QUESTIONS", $"Không đủ câu hỏi hợp lệ trong ngân hàng câu hỏi cho quy tắc ngẫu nhiên vị trí {rule.Position}. Cần {rule.PickCount}, chỉ có {pool.Count}."));
            }

            var picked = pool.Take(rule.PickCount).Select(q => q.Id);
            drawnQuestionIds.AddRange(picked);
        }

        if (drawnQuestionIds.Count == 0)
        {
            return Result.Failure<DrawnQuizDto>(new Error("NOT_ENOUGH_QUESTIONS", "Bài thi không có câu hỏi nào."));
        }

        return Result.Success(new DrawnQuizDto(quizBlockId, drawnQuestionIds));
    }

    public Result<AssignmentDefinitionDto> GetAssignmentDefinition(Guid assignmentBlockId)
    {
        AssignmentConfig? ac = contentRepository.GetAssignmentConfigAsync(assignmentBlockId).GetAwaiter().GetResult();
        if (ac is null)
        {
            return Result.Failure<AssignmentDefinitionDto>(new Error("ASSIGNMENT_NOT_FOUND", "Bài tập không tồn tại."));
        }

        return Result.Success(new AssignmentDefinitionDto(
            assignmentBlockId,
            ac.DueAt,
            ac.MaxPoints,
            (int)ac.MaxFileSizeBytes));
    }

    public Result<IReadOnlyList<QuestionDetailDto>> GetQuestionsByIds(IReadOnlyList<Guid> ids, bool includeAnswerKey)
    {
        if (ids.Count == 0)
        {
            return Result.Success<IReadOnlyList<QuestionDetailDto>>([]);
        }

        IReadOnlyList<Question> questions = contentRepository.GetQuestionsByIdsAsync(ids).GetAwaiter().GetResult();
        IReadOnlyDictionary<Guid, IReadOnlyList<QuestionOption>> optionsMap = contentRepository.GetOptionsForQuestionsAsync(ids).GetAwaiter().GetResult();

        var dtos = new List<QuestionDetailDto>();
        foreach (Question q in questions)
        {
            optionsMap.TryGetValue(q.Id, out var options);
            options ??= [];

            var optionDtos = options.OrderBy(o => o.Position).Select(o => new QuestionOptionDto(
                o.Id,
                o.Position,
                o.Content,
                o.MatchContent,
                o.BlankNo,
                includeAnswerKey ? o.IsCorrect : null
            )).ToList();

            string stemOut = q.Stem;
            if (!includeAnswerKey && q.QuestionType == QuestionType.FillBlank)
            {
                stemOut = System.Text.RegularExpressions.Regex.Replace(stemOut, @"\{\{[^}]+\}\}", "{{blank}}");
            }

            dtos.Add(new QuestionDetailDto(
                q.Id,
                FormatQuestionType(q.QuestionType),
                stemOut,
                includeAnswerKey ? q.Explanation : null,
                includeAnswerKey ? q.ReferenceAnswer : null,
                q.DifficultyCode,
                q.DefaultPoints,
                optionDtos
            ));
        }

        var ordered = ids.Select(id => dtos.FirstOrDefault(d => d.Id == id)).OfType<QuestionDetailDto>().ToList();
        return Result.Success<IReadOnlyList<QuestionDetailDto>>(ordered);
    }

    public Result<PracticeQuestionDto> GetQuestionForPractice(Guid blockId)
    {
        PublishedBlock? pb = contentRepository.GetPublishedBlockByIdAsync(blockId).GetAwaiter().GetResult();
        if (pb is null || pb.BlockType != BlockType.Question || !pb.QuestionId.HasValue)
        {
            return Result.Failure<PracticeQuestionDto>(new Error("QUESTION_NOT_FOUND", "Không tìm thấy câu hỏi thực hành."));
        }

        Question? q = contentRepository.GetQuestionByIdAsync(pb.QuestionId.Value).GetAwaiter().GetResult();
        if (q is null)
        {
            return Result.Failure<PracticeQuestionDto>(new Error("QUESTION_NOT_FOUND", "Câu hỏi không tồn tại."));
        }

        IReadOnlyList<QuestionOption> opts = contentRepository.GetQuestionOptionsAsync(q.Id).GetAwaiter().GetResult();
        var practiceOpts = opts
            .OrderBy(o => o.Position)
            .Select(o => new PracticeOptionDto(o.Id, o.Position, o.Content, o.MatchContent, o.BlankNo))
            .ToList();

        string apiQuestionType = FormatQuestionType(q.QuestionType);
        string safeStem = q.QuestionType == QuestionType.FillBlank
            ? System.Text.RegularExpressions.Regex.Replace(q.Stem, @"\{\{[^}]+\}\}", "______")
            : q.Stem;

        List<string>? distractors = null;
        if (!string.IsNullOrWhiteSpace(q.SettingsJson))
        {
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(q.SettingsJson);
                if (doc.RootElement.TryGetProperty("distractors", out var dProp) && dProp.ValueKind == System.Text.Json.JsonValueKind.Array)
                {
                    distractors = dProp.EnumerateArray()
                        .Select(e => e.GetString())
                        .Where(s => !string.IsNullOrWhiteSpace(s))
                        .Cast<string>()
                        .ToList();
                }
            }
            catch { }
        }

        return Result.Success(new PracticeQuestionDto(
            blockId,
            q.Id,
            apiQuestionType,
            safeStem,
            practiceOpts,
            q.AllowMultiple,
            q.DefaultPoints,
            distractors));
    }

    public Result<PracticeResultDto> EvaluatePracticeAnswer(Guid blockId, AnswerPayload answer)
    {
        PublishedBlock? pb = contentRepository.GetPublishedBlockByIdAsync(blockId).GetAwaiter().GetResult();
        if (pb is null || pb.BlockType != BlockType.Question || !pb.QuestionId.HasValue)
        {
            return Result.Failure<PracticeResultDto>(new Error("QUESTION_NOT_FOUND", "Không tìm thấy câu hỏi thực hành."));
        }

        Question? q = contentRepository.GetQuestionByIdAsync(pb.QuestionId.Value).GetAwaiter().GetResult();
        if (q is null)
        {
            return Result.Failure<PracticeResultDto>(new Error("QUESTION_NOT_FOUND", "Câu hỏi không tồn tại."));
        }

        IReadOnlyList<QuestionOption> opts = contentRepository.GetQuestionOptionsAsync(q.Id).GetAwaiter().GetResult();
        bool isCorrect = false;

        switch (q.QuestionType)
        {
            case QuestionType.MultipleChoice:
            case QuestionType.TrueFalse:
            {
                HashSet<Guid> correctIds = opts.Where(o => o.IsCorrect).Select(o => o.Id).ToHashSet();
                HashSet<Guid> selectedIds = (answer.SelectedOptionIds ?? []).ToHashSet();
                isCorrect = correctIds.Count > 0 && correctIds.SetEquals(selectedIds);
                break;
            }
            case QuestionType.FillBlank:
            {
                List<QuestionOption> blanks = opts.OrderBy(o => o.BlankNo ?? o.Position).ToList();
                string[] submittedParts = (answer.TextAnswer ?? string.Empty).Split(';');
                if (blanks.Count > 0)
                {
                    HashSet<int> caseSensitiveBlanks = [];
                    if (!string.IsNullOrWhiteSpace(q.SettingsJson))
                    {
                        try
                        {
                            using var doc = System.Text.Json.JsonDocument.Parse(q.SettingsJson);
                            if (doc.RootElement.TryGetProperty("caseSensitiveBlanks", out var csProp) && csProp.ValueKind == System.Text.Json.JsonValueKind.Array)
                            {
                                foreach (var el in csProp.EnumerateArray())
                                {
                                    if (el.TryGetInt32(out int bNo)) caseSensitiveBlanks.Add(bNo);
                                }
                            }
                        }
                        catch { }
                    }

                    isCorrect = true;
                    for (int i = 0; i < blanks.Count; i++)
                    {
                        string expected = blanks[i].Content.Trim();
                        string actual = i < submittedParts.Length ? submittedParts[i].Trim() : string.Empty;
                        int blankNo = blanks[i].BlankNo ?? (i + 1);
                        StringComparison cmp = caseSensitiveBlanks.Contains(blankNo)
                            ? StringComparison.Ordinal
                            : StringComparison.OrdinalIgnoreCase;
                        if (!string.Equals(expected, actual, cmp))
                        {
                            isCorrect = false;
                            break;
                        }
                    }
                }
                break;
            }
            case QuestionType.Matching:
            {
                IReadOnlyDictionary<Guid, string> matches = answer.Matches ?? new Dictionary<Guid, string>();
                isCorrect = opts.Count > 0 && opts.All(o =>
                    matches.TryGetValue(o.Id, out string? actualRight) &&
                    string.Equals(actualRight?.Trim(), (o.MatchContent ?? string.Empty).Trim(), StringComparison.OrdinalIgnoreCase));
                break;
            }
            case QuestionType.ShortEssay:
            case QuestionType.Essay:
            {
                string submitted = (answer.TextAnswer ?? string.Empty).Trim();
                if (!string.IsNullOrWhiteSpace(submitted))
                {
                    isCorrect = string.IsNullOrWhiteSpace(q.ReferenceAnswer) ||
                        string.Equals(submitted, q.ReferenceAnswer.Trim(), StringComparison.OrdinalIgnoreCase);
                }
                break;
            }
        }

        string? correctAnswer = q.QuestionType switch
        {
            QuestionType.MultipleChoice or QuestionType.TrueFalse =>
                string.Join(", ", opts.Where(o => o.IsCorrect).OrderBy(o => o.Position).Select(o => o.Content)),
            QuestionType.FillBlank => FormatFillBlankCorrectAnswer(opts),
            QuestionType.Matching => string.Join(
                " | ",
                opts.OrderBy(o => o.Position).Select(o => $"{o.Content} → {o.MatchContent}")),
            QuestionType.ShortEssay or QuestionType.Essay => q.ReferenceAnswer,
            _ => null
        };

        if (string.IsNullOrWhiteSpace(correctAnswer))
        {
            correctAnswer = null;
        }

        string? feedback = !string.IsNullOrWhiteSpace(q.Explanation)
            ? q.Explanation
            : q.ReferenceAnswer;

        return Result.Success(new PracticeResultDto(
            isCorrect,
            feedback,
            isCorrect ? q.DefaultPoints : 0m,
            correctAnswer));
    }

    private static string FormatFillBlankCorrectAnswer(IReadOnlyList<QuestionOption> opts)
    {
        List<QuestionOption> blanks = opts.OrderBy(o => o.BlankNo ?? o.Position).ToList();
        if (blanks.Count == 0)
        {
            return string.Empty;
        }
        if (blanks.Count == 1)
        {
            return blanks[0].Content;
        }
        return string.Join(" | ", blanks.Select((b, idx) => $"Ô {b.BlankNo ?? (idx + 1)}: {b.Content}"));
    }

    public Result ImportAiGeneratedQuestions(Guid courseId, Guid requesterUserId, Guid aiJobId, IReadOnlyList<AiQuestionItem> items)
    {
        Result<IReadOnlyList<Guid>> res = ImportAiGeneratedQuestionsWithIds(courseId, requesterUserId, aiJobId, items);
        return res.IsSuccess ? Result.Success() : Result.Failure(res.Error);
    }

    public Result<IReadOnlyList<Guid>> ImportAiGeneratedQuestionsWithIds(Guid courseId, Guid requesterUserId, Guid aiJobId, IReadOnlyList<AiQuestionItem> items)
    {
        Result<CourseAccessDto> accessResult = courseContract.GetCourseAccess(
            courseId,
            requesterUserId,
            AccessPurpose.Normal);

        if (accessResult.IsFailure || !accessResult.Value.Exists)
        {
            return Result.Failure<IReadOnlyList<Guid>>(new Error("COURSE_NOT_FOUND", "Course not found."));
        }

        if (!accessResult.Value.IsOwner)
        {
            return Result.Failure<IReadOnlyList<Guid>>(new Error("FORBIDDEN", "Only course owner can import AI questions."));
        }

        QuestionBank? bank = contentRepository.GetQuestionBankByCourseIdAsync(courseId).GetAwaiter().GetResult();
        if (bank is null)
        {
            bank = new QuestionBank(Guid.NewGuid(), courseId);
            contentRepository.AddQuestionBankAsync(bank).GetAwaiter().GetResult();
        }

        List<Guid> createdIds = [];
        foreach (AiQuestionItem item in items)
        {
            string normalizedType = (item.QuestionType ?? "MULTIPLE_CHOICE").Replace("_", "").Trim();
            bool isMultiSelect = normalizedType.Equals("MULTIPLESELECT", StringComparison.OrdinalIgnoreCase);
            QuestionType qType = QuestionType.MultipleChoice;
            if (!isMultiSelect && Enum.TryParse<QuestionType>(normalizedType, true, out var parsedType))
            {
                qType = parsedType;
            }

            bool allowMultiple = qType == QuestionType.MultipleChoice && (isMultiSelect || (item.Options?.Count(o => o.IsCorrect) ?? 0) > 1);
            Guid questionId = Guid.NewGuid();

            var options = (item.Options ?? []).Select(opt => new QuestionOption(
                id: Guid.NewGuid(),
                questionId: questionId,
                position: (ushort)opt.Position,
                content: opt.Content,
                matchContent: opt.MatchContent,
                blankNo: opt.BlankNo.HasValue ? (byte)opt.BlankNo.Value : null,
                isCorrect: opt.IsCorrect
            )).ToList();

            var readyValidation = QuestionValidator.ValidateForReady(
                qType,
                allowMultiple,
                item.Stem,
                item.Explanation,
                item.ReferenceAnswer,
                options);

            var q = new Question(
                id: questionId,
                bankId: bank.Id,
                questionType: qType,
                allowMultiple: allowMultiple,
                stem: item.Stem,
                explanation: item.Explanation,
                referenceAnswer: item.ReferenceAnswer,
                difficultyCode: 1,
                defaultPoints: item.DefaultPoints > 0 ? item.DefaultPoints : 1.0m,
                status: readyValidation.IsSuccess ? QuestionStatus.Ready : QuestionStatus.Draft,
                origin: QuestionOrigin.Ai,
                aiJobId: aiJobId,
                aiItemNo: (ushort)item.ItemNo);

            IReadOnlyList<string> tags = item.Tags is not null && item.Tags.Count > 0 ? item.Tags : ["AI"];
            contentRepository.AddQuestionWithOptionsAndTagsAsync(q, options, tags).GetAwaiter().GetResult();
            createdIds.Add(q.Id);
        }

        contentRepository.SaveChangesAsync().GetAwaiter().GetResult();
        return Result.Success<IReadOnlyList<Guid>>(createdIds);
    }

    public Result ImportAiGeneratedFlashcards(Guid chapterId, Guid requesterUserId, Guid aiJobId, IReadOnlyList<Flashcard> cards)
    {
        Chapter? chapter = contentRepository.GetChapterByIdAsync(chapterId).GetAwaiter().GetResult();
        if (chapter is null || chapter.IsDeleted)
        {
            return Result.Failure(new Error("CHAPTER_NOT_FOUND", "Chapter was not found."));
        }

        Result<CourseAccessDto> accessResult = courseContract.GetCourseAccess(
            chapter.CourseId,
            requesterUserId,
            AccessPurpose.Normal);

        if (accessResult.IsFailure || !accessResult.Value.Exists)
        {
            return Result.Failure(new Error("COURSE_NOT_FOUND", "Course not found."));
        }

        if (!accessResult.Value.IsOwner)
        {
            return Result.Failure(new Error("FORBIDDEN", "Only course owner can import flashcards."));
        }

        IReadOnlyList<Block> existingBlocks = contentRepository.GetBlocksByChapterIdAsync(chapterId).GetAwaiter().GetResult();
        var blocks = existingBlocks.ToList();
        int nextPos = blocks.Count > 0 ? blocks.Max(b => b.Position) + 1 : 1;

        string flashcardJson = System.Text.Json.JsonSerializer.Serialize(cards, new System.Text.Json.JsonSerializerOptions
        {
            PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase
        });

        var flashcardBlock = new Block(
            id: Guid.NewGuid(),
            chapterId: chapterId,
            blockType: BlockType.Flashcard,
            position: nextPos,
            title: "Flashcard (AI)",
            body: null,
            resourceId: null,
            questionId: null,
            flashcards: flashcardJson,
            aiJobId: aiJobId,
            aiReviewStatus: AiReviewStatus.Pending);

        blocks.Add(flashcardBlock);
        contentRepository.ReplaceBlocksAsync(chapterId, blocks).GetAwaiter().GetResult();
        contentRepository.SaveChangesAsync().GetAwaiter().GetResult();

        return Result.Success();
    }

    public Result<string> GetChapterTextForAi(Guid chapterId, Guid requesterUserId)
    {
        Chapter? chapter = contentRepository.GetChapterByIdAsync(chapterId).GetAwaiter().GetResult();
        if (chapter is null || chapter.IsDeleted)
        {
            return Result.Failure<string>(new Error("CHAPTER_NOT_FOUND", "Chapter was not found."));
        }

        Result<CourseAccessDto> accessResult = courseContract.GetCourseAccess(
            chapter.CourseId,
            requesterUserId,
            AccessPurpose.Normal);

        if (accessResult.IsFailure || !accessResult.Value.Exists)
        {
            return Result.Failure<string>(new Error("COURSE_NOT_FOUND", "Course not found."));
        }

        if (!accessResult.Value.IsOwner)
        {
            return Result.Failure<string>(new Error("FORBIDDEN", "Only course owner can extract chapter text for AI."));
        }

        IReadOnlyList<Block> draftBlocks = contentRepository.GetBlocksByChapterIdAsync(chapterId).GetAwaiter().GetResult();
        var texts = new List<string>();
        if (!string.IsNullOrWhiteSpace(chapter.Title)) texts.Add(chapter.Title);
        if (!string.IsNullOrWhiteSpace(chapter.Description)) texts.Add(chapter.Description);

        foreach (Block block in draftBlocks.OrderBy(b => b.Position))
        {
            if (!string.IsNullOrWhiteSpace(block.Title)) texts.Add(block.Title);
            if (!string.IsNullOrWhiteSpace(block.Body)) texts.Add(block.Body);
            if (!string.IsNullOrWhiteSpace(block.Flashcards)) texts.Add(block.Flashcards);
        }

        string resultText = string.Join("\n\n", texts.Where(t => !string.IsNullOrWhiteSpace(t)));
        if (string.IsNullOrWhiteSpace(resultText))
        {
            resultText = chapter.Title ?? string.Empty;
        }

        return Result.Success(resultText);
    }
}
