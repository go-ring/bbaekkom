package com.samulnori.bbaekkom.domain.character.controller;

import com.samulnori.bbaekkom.common.dto.ApiResponse;
import com.samulnori.bbaekkom.common.dto.PageResponse;
import com.samulnori.bbaekkom.domain.character.dto.request.CharacterCreateConfirmRequest;
import com.samulnori.bbaekkom.domain.character.dto.request.CharacterNameUpdateRequest;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterCreateConfirmResponse;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterCreationLimitResponse;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterDetailResponse;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterNameUpdateResponse;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterSummaryResponse;
import com.samulnori.bbaekkom.domain.character.service.CharacterCreationLimitService;
import com.samulnori.bbaekkom.domain.character.service.CharacterCreateService;
import com.samulnori.bbaekkom.domain.character.service.CharacterService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/profiles/{profile_id}/characters")
@Validated
public class CharacterController {

    private final CharacterService characterService;
    private final CharacterCreateService characterCreateService;
    private final CharacterCreationLimitService characterCreationLimitService;

    @PostMapping("")
    public ResponseEntity<ApiResponse<CharacterCreateConfirmResponse>> confirmCharacterCreation(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Min(1) Long profileId,
            @RequestBody @Valid CharacterCreateConfirmRequest request) {

        CharacterCreateConfirmResponse response = characterCreateService.confirmCharacterCreation(
                currentUserId,
                profileId,
                request);

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(ApiResponse.success(
                        HttpStatus.CREATED.value(),
                        "캐릭터 생성 확정 성공",
                        response));
    }

    @GetMapping("/creation-limit")
    public ResponseEntity<ApiResponse<CharacterCreationLimitResponse>> getCharacterCreationLimit(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Min(1) Long profileId) {

        CharacterCreationLimitResponse response = characterCreationLimitService.getCreationLimit(
                currentUserId,
                profileId);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "캐릭터 생성 가능 횟수 조회 성공",
                        response));
    }

    /**
     * 최근 대화한 캐릭터 조회 API
     * 해당 프로필이 소유한 캐릭터 중 lastChatAt이 가장 최근인 캐릭터 하나를 조회합니다.
     *
     * @param profileId 프로필 ID
     * @return 최근 대화한 캐릭터 상세 정보 응답
     */
    @GetMapping("/recent")
    public ResponseEntity<ApiResponse<CharacterDetailResponse>> getRecentCharacter(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") Long profileId) {

        CharacterDetailResponse response = characterService.getRecentCharacter(currentUserId, profileId);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "최근 대화한 캐릭터 조회 성공",
                        response));
    }

    /**
     * 캐릭터 목록 조회 API
     *
     * @param profileId 프로필 ID
     * @param page 페이지 번호 (0부터 시작)
     * @param size 페이지 크기 (최소 1)
     * @return 페이징 처리된 캐릭터 목록 응답 (PageResponse)
     */
    @GetMapping("")
    public ResponseEntity<ApiResponse<PageResponse<CharacterSummaryResponse>>> getCharacterList(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") Long profileId,
            @RequestParam(name = "page", defaultValue = "0") @Min(0) int page,
            @RequestParam(name = "size", defaultValue = "30") @Min(1) int size) {

        // 정렬 기준: 1. 대화 기록 없는 캐릭터 우선 (lastChatAt IS NULL)
        //          2. 대화 기록 없는 것 중에서는 최신 생성순 (createdAt DESC)
        //          3. 대화 기록 있는 것 중에서는 최신 대화순 (lastChatAt DESC)
        Pageable pageable = PageRequest.of(page, size);

        PageResponse<CharacterSummaryResponse> response = characterService.getCharacterList(currentUserId, profileId, pageable);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "캐릭터 목록 조회 성공",
                        response));
    }

    /**
     * 캐릭터 상세 조회 API
     *
     * @param profileId 프로필 ID
     * @param characterId 캐릭터 ID
     * @return 캐릭터 상세 정보 응답
     */
    @GetMapping("/{character_id}")
    public ResponseEntity<ApiResponse<CharacterDetailResponse>> getCharacterDetail(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") Long profileId,
            @PathVariable("character_id") Long characterId) {

        CharacterDetailResponse response = characterService.getCharacterDetail(currentUserId, profileId, characterId);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "캐릭터 상세 조회 성공",
                        response));
    }

    @PatchMapping("/{character_id}/name")
    public ResponseEntity<ApiResponse<CharacterNameUpdateResponse>> updateCharacterName(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Min(1) Long profileId,
            @PathVariable("character_id") @Min(1) Long characterId,
            @RequestBody @Valid CharacterNameUpdateRequest request) {

        CharacterNameUpdateResponse response = characterService.updateCharacterName(
                currentUserId,
                profileId,
                characterId,
                request);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "캐릭터 이름 설정 성공",
                        response));
    }

    /**
     * 캐릭터 삭제 API
     *
     * @param profileId 프로필 ID
     * @param characterId 캐릭터 ID
     * @return 삭제 결과 응답
     */
    @DeleteMapping("/{character_id}")
    public ResponseEntity<ApiResponse<Void>> deleteCharacter(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") Long profileId,
            @PathVariable("character_id") Long characterId) {

        characterService.deleteCharacter(currentUserId, profileId, characterId);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "캐릭터 삭제 성공",
                        null));
    }
}
